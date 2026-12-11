import type { APIRequestContext, Locator, Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import {
  ALEX,
  chooseTheme,
  emptyDatabase,
  expectChosen,
  resetToSampleData,
  signInOnScreen,
  turnOnDarkMode,
} from "./helpers";

test.beforeAll(resetToSampleData);

const LIGHT_PAGE = "rgb(240, 244, 245)";
const DARK_PAGE = "rgb(4, 35, 46)";
const BLACK = "rgb(0, 0, 0)";
const SEA_MIST = "rgb(205, 216, 219)";

const html = (page: Page) => page.locator("html");

function style(
  locator: Locator,
  property: "backgroundColor" | "color" | "fill",
) {
  return locator.evaluate(
    (element, name) => getComputedStyle(element)[name],
    property,
  );
}

/** The element's own shadow. Tailwind puts empty ring shadows in front of it, so it's the last one. */
async function shadow(locator: Locator) {
  const layers = await locator.evaluate(
    (element) => getComputedStyle(element).boxShadow,
  );
  return layers.split(/,\s*(?=rgba?\()/).at(-1);
}

async function recordPaths(request: APIRequestContext) {
  const first = async (route: string) =>
    (await (await request.get(`/api${route}`)).json())[0].id;
  return [
    `/organizations/${await first("/organizations")}`,
    `/contacts/${await first("/contacts")}`,
    `/deals/${await first("/deals")}`,
  ];
}

test("a fresh browser opens in light mode, with Light chosen in the menu", async ({
  page,
}) => {
  await page.goto("/");
  await expectChosen(page, "Light");
  await expect(html(page)).not.toHaveAttribute("data-theme", "dark");
  expect(await style(page.locator("body"), "backgroundColor")).toBe(LIGHT_PAGE);
});

test("Dark from the menu shows at once and is remembered after a reload, and Light puts it back", async ({
  page,
}) => {
  await page.goto("/");
  await turnOnDarkMode(page);
  expect(await style(page.locator("body"), "backgroundColor")).toBe(DARK_PAGE);
  expect(await style(page.getByRole("banner"), "backgroundColor")).toBe(BLACK);

  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expectChosen(page, "Dark");
  expect(await style(page.locator("body"), "backgroundColor")).toBe(DARK_PAGE);

  await chooseTheme(page, "Light");
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await page.reload();
  await expectChosen(page, "Light");
  expect(await style(page.locator("body"), "backgroundColor")).toBe(LIGHT_PAGE);
});

test("System follows the device's setting, the moment it changes, and after a reload", async ({
  page,
}) => {
  await page.emulateMedia({ colorScheme: "dark" });
  await page.goto("/");
  await chooseTheme(page, "System");
  await expect(html(page)).toHaveAttribute("data-theme", "dark");

  await page.emulateMedia({ colorScheme: "light" });
  await expect(html(page)).toHaveAttribute("data-theme", "light");
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(html(page)).toHaveAttribute("data-theme", "dark");

  await page.reload();
  await expect(html(page)).toHaveAttribute("data-theme", "dark");
  await expectChosen(page, "System");
  expect(await style(page.locator("body"), "backgroundColor")).toBe(DARK_PAGE);
});

for (const [theme, device] of [
  ["Dark", "light"],
  ["System", "dark"],
] as const) {
  test(`a remembered ${theme} on a ${device} device is set before the app's code runs, so light mode never flashes`, async ({
    page,
  }) => {
    await page.emulateMedia({ colorScheme: device });
    await page.goto("/");
    await chooseTheme(page, theme);
    await expect(html(page)).toHaveAttribute("data-theme", "dark");

    let release = () => {};
    const held = new Promise<void>((resolve) => (release = resolve));
    await page.route("**/src/main.tsx", async (route) => {
      await held;
      await route.continue();
    });
    const reloaded = page.reload();
    await page.waitForFunction(() => document.body !== null);
    expect(
      await page.evaluate(
        () => document.getElementById("root")?.childElementCount,
      ),
    ).toBe(0);
    await expect(html(page)).toHaveAttribute("data-theme", "dark");
    release();
    await reloaded;
    await expectChosen(page, theme);
  });
}

test("the menu is in the top bar on every screen, and works on each", async ({
  page,
  request,
}) => {
  await page.goto("/");
  const paths = [
    "/",
    "/organizations",
    "/contacts",
    "/deals",
    "/pipeline",
    ...(await recordPaths(request)),
    "/nope",
  ];
  for (const path of paths) {
    await page.goto(path);
    const dark = (await html(page).getAttribute("data-theme")) === "dark";
    await chooseTheme(page, dark ? "Light" : "Dark");
    await expect(html(page), path).toHaveAttribute(
      "data-theme",
      dark ? "light" : "dark",
    );
  }
});

test("with storage that refuses, the menu still works for the visit and the app opens light next time", async ({
  page,
}) => {
  // Supabase then keeps the session in memory only, so each visit starts at the sign-in screen.
  await page.addInitScript(() => {
    const refuse = () => {
      throw new DOMException("The storage is blocked", "SecurityError");
    };
    Storage.prototype.getItem = refuse;
    Storage.prototype.setItem = refuse;
  });
  await page.goto("/");
  await signInOnScreen(page, ALEX.email);
  await expectChosen(page, "Light");
  await turnOnDarkMode(page);
  expect(await style(page.locator("body"), "backgroundColor")).toBe(DARK_PAGE);

  await page.reload();
  await signInOnScreen(page, ALEX.email);
  await expectChosen(page, "Light");
  expect(await style(page.locator("body"), "backgroundColor")).toBe(LIGHT_PAGE);
});

test("emptying and reseeding the data leave dark mode on", async ({
  page,
}) => {
  await page.goto("/deals");
  await turnOnDarkMode(page);
  try {
    emptyDatabase();
    await page.reload();
    await expect(page.getByText("No deals yet")).toBeVisible();
    await expect(html(page)).toHaveAttribute("data-theme", "dark");

    resetToSampleData();
    await page.reload();
    await expectChosen(page, "Dark");
    expect(await style(page.locator("body"), "backgroundColor")).toBe(
      DARK_PAGE,
    );
  } finally {
    resetToSampleData();
  }
});

test.describe("in dark mode", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await turnOnDarkMode(page);
  });

  test("the charts, the Won stage and its chips follow", async ({ page }) => {
    const bars = page.locator(".recharts-bar-rectangle path");
    await expect(bars.first()).toBeVisible();
    expect(await style(bars.first(), "fill")).toBe(SEA_MIST);

    await page.goto("/pipeline");
    const wonHead = page.getByTestId("column-won").locator("> div").first();
    expect(await style(wonHead, "backgroundColor")).toBe(SEA_MIST);

    await page.goto("/deals");
    const wonChip = page
      .getByRole("cell")
      .getByText("Won", { exact: true })
      .first();
    expect(await style(wonChip, "backgroundColor")).toBe(SEA_MIST);
  });

  test("dialogs, pickers and messages follow", async ({ page }) => {
    await page.goto("/deals");
    await page.getByRole("button", { name: "Add deal" }).click();
    const form = page.getByRole("dialog", { name: "Add deal" });
    expect(await style(form, "backgroundColor")).toBe(BLACK);
    expect(await shadow(form)).toBe("rgba(0, 0, 0, 0.6) 0px 12px 40px 0px");

    await form.getByRole("combobox", { name: "Organization", exact: true }).click();
    const picker = page.getByRole("dialog").last();
    expect(await style(picker, "backgroundColor")).toBe(BLACK);
    expect(await shadow(picker)).toBe("rgba(0, 0, 0, 0.5) 0px 8px 28px 0px");
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");

    await page
      .getByRole("button", { name: /^Delete / })
      .first()
      .click();
    expect(await style(page.getByRole("alertdialog"), "backgroundColor")).toBe(
      BLACK,
    );
    expect(await shadow(page.getByRole("alertdialog"))).toBe(
      "rgba(0, 0, 0, 0.6) 0px 12px 40px 0px",
    );
    await page.keyboard.press("Escape");

    await page.goto("/organizations");
    await page
      .getByRole("button", { name: /^Edit / })
      .first()
      .click();
    await page
      .getByRole("dialog")
      .getByRole("button", { name: "Save organization" })
      .click();
    const message = page
      .locator("[data-sonner-toast]")
      .filter({ hasText: "Organization saved." });
    await expect(message).toBeVisible();
    expect(await style(message, "backgroundColor")).toBe(BLACK);
    expect(await style(message, "color")).toBe(SEA_MIST);
  });
});

/**
 * Every visible piece of HTML text inside `scope` whose contrast with the solid
 * background behind it is under 4.5:1. Decision 2's exception, white on the exact
 * brand Cerulean and Raspberry fills, is allowed only in the places it names. The
 * funnel is the fourth, and its text is SVG, which this walk doesn't read.
 */
function lowContrastText(page: Page, scope = "body") {
  return page.evaluate((selector) => {
    type Rgba = [number, number, number, number];
    const EXCEPTIONS = ["17,138,178", "239,71,111"]; // Cerulean and Raspberry, under white text.
    const EXCEPTION_PLACES = [
      '[data-testid="pipeline-band"]', // The pipeline band
      'section[data-testid^="column-"] > div:first-child', // The pipeline's column headers
      ".btn-danger", // The delete buttons
    ].join(", ");

    const parse = (value: string): Rgba => {
      const numbers = value.match(/[\d.]+/g)!.map(Number);
      return [numbers[0], numbers[1], numbers[2], numbers[3] ?? 1];
    };
    const over = (top: Rgba, bottom: Rgba): Rgba => {
      const a = top[3];
      return [0, 1, 2]
        .map((i) => top[i] * a + bottom[i] * (1 - a))
        .concat(1) as Rgba;
    };
    const luminance = ([r, g, b]: Rgba) =>
      [r, g, b]
        .map((c) => c / 255)
        .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
        .reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i], 0);
    const ratio = (one: Rgba, two: Rgba) => {
      const [high, low] = [luminance(one), luminance(two)].sort(
        (a, b) => b - a,
      );
      return (high + 0.05) / (low + 0.05);
    };

    function background(element: Element | null): Rgba {
      const layers: Rgba[] = [];
      for (let at = element; at; at = at.parentElement) {
        const color = parse(getComputedStyle(at).backgroundColor);
        if (color[3] > 0) layers.push(color);
        if (color[3] === 1) break;
      }
      return layers.reduceRight((below, layer) => over(layer, below), [
        255, 255, 255, 1,
      ] as Rgba);
    }

    const faded = (element: Element) => {
      for (let at: Element | null = element; at; at = at.parentElement) {
        if (Number(getComputedStyle(at).opacity) < 1 || at.matches(":disabled"))
          return true;
      }
      return false;
    };

    const failures: string[] = [];
    for (const element of document
      .querySelector(selector)!
      .querySelectorAll("*")) {
      if (
        element.closest("svg") ||
        !element.getClientRects().length ||
        faded(element)
      )
        continue;
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === Node.TEXT_NODE)
        .map((node) => node.textContent!.trim())
        .join(" ")
        .trim();
      if (!text) continue;
      const style = getComputedStyle(element);
      if (style.visibility === "hidden") continue;
      const back = background(element);
      const fore = over(parse(style.color), back);
      const found = ratio(fore, back);
      const allowed =
        fore.slice(0, 3).join(",") === "255,255,255" &&
        EXCEPTIONS.includes(back.slice(0, 3).join(",")) &&
        element.closest(EXCEPTION_PLACES) !== null;
      if (found < 4.5 && !allowed)
        failures.push(`${found.toFixed(2)}:1 "${text.slice(0, 40)}"`);
    }
    return failures;
  }, scope);
}

test.describe("text in dark mode", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/");
    await turnOnDarkMode(page);
  });

  test("reaches 4.5:1 on every screen, apart from the agreed exceptions", async ({
    page,
    request,
  }) => {
    const paths = [
      "/",
      "/organizations",
      "/contacts",
      "/deals",
      "/pipeline",
      ...(await recordPaths(request)),
      "/nope",
    ];
    for (const path of paths) {
      await page.goto(path);
      await page.waitForLoadState("networkidle");
      expect(await lowContrastText(page), path).toEqual([]);
    }
  });

  test("reaches 4.5:1 in an open form and its picker", async ({ page }) => {
    await page.goto("/deals");
    await page.getByRole("button", { name: "Add deal" }).click();
    await page
      .getByRole("dialog", { name: "Add deal" })
      .getByRole("combobox", { name: "Organization", exact: true })
      .click();
    expect(await lowContrastText(page, '[role="dialog"]')).toEqual([]);
  });

  test("allows white on the brand Cerulean only in the places decision 2 names", async ({
    page,
  }) => {
    await page.goto("/pipeline");
    await page.waitForLoadState("networkidle");
    await page.evaluate(() => {
      const elsewhere = document.createElement("div");
      elsewhere.textContent = "Somewhere new";
      elsewhere.style.background = "rgb(17, 138, 178)";
      elsewhere.style.color = "rgb(255, 255, 255)";
      document.querySelector("main")!.append(elsewhere);
    });
    expect(await lowContrastText(page)).toEqual([
      expect.stringContaining('"Somewhere new"'),
    ]);
  });
});
