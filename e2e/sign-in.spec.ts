import { expect, test } from "./fixtures";
import { ALEX, API, JORDAN, PEOPLE, addLinkedDeal, chooseTheme, signInThroughScreen, signedInAs } from "./helpers";

const SIGN_IN = { name: "Sign in", level: 1 } as const;

test.describe("signed out", () => {
  test.use({ signedOut: true });

  test("a shared link shows the sign-in screen with no top bar, then opens the record once signed in", async ({
    page,
    request,
    playwright,
    baseURL,
  }) => {
    const asAlex = await playwright.request.newContext({
      baseURL,
      extraHTTPHeaders: await signedInAs(request, ALEX.email),
    });
    const { deal } = await addLinkedDeal(asAlex, "Shared link");
    await asAlex.dispose();

    await page.goto(`/deals/${deal.id}`);
    await expect(page.getByRole("heading", SIGN_IN)).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page.getByLabel("Email")).toBeFocused();
    await expect(page.getByText("People are added by whoever runs Accountable.")).toBeVisible();

    await signInThroughScreen(page, ALEX.email);

    await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`));
    await expect(page.getByRole("heading", { level: 1, name: "Shared link" })).toBeVisible();
  });

  test("a wrong password says so without saying which, keeps the email and clears the password", async ({
    page,
    expectConsoleError,
  }) => {
    expectConsoleError(/status of 400.*test-auth/);
    await page.goto("/");
    await page.getByLabel("Email").fill(ALEX.email);
    await page.getByLabel("Password").fill("not it");
    await page.getByLabel("Password").press("Enter");

    await expect(page.getByRole("alert")).toHaveText("Email or password is wrong.");
    await expect(page.getByLabel("Email")).toHaveValue(ALEX.email);
    await expect(page.getByLabel("Password")).toHaveValue("");
    await expect(page.getByRole("navigation")).toHaveCount(0);
  });

  test("an unknown email gets the same message", async ({ page, expectConsoleError }) => {
    expectConsoleError(/status of 400.*test-auth/);
    await page.goto("/contacts");
    await page.getByLabel("Email").fill("nobody@accountable.test");
    await page.getByLabel("Password").fill(PEOPLE.password);
    await page.getByRole("button", { name: "Sign in" }).click();
    await expect(page.getByRole("alert")).toHaveText("Email or password is wrong.");
  });

  test("the sign-in screen follows a remembered dark theme", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("accountable-mode", "dark"));
    await page.goto("/");
    await expect(page.getByRole("heading", SIGN_IN)).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    const panel = page.getByRole("heading", SIGN_IN).locator("..");
    expect(await panel.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(0, 0, 0)");
  });

  test("the menu names who's signed in, and signing out shows the sign-in screen, keeps the theme and forgets the records", async ({
    page,
  }) => {
    await page.goto("/organizations");
    await signInThroughScreen(page, ALEX.email);
    await expect(page.locator("tbody tr").first()).toBeVisible();
    const menuButton = page.getByRole("button", { name: "Your account" });
    await expect(menuButton).toHaveText("AR");
    await expect(menuButton).toHaveAttribute("title", "Alex Rivera");

    await chooseTheme(page, "Dark");
    await menuButton.click();
    const menu = page.getByRole("menu");
    await expect(menu).toContainText("Alex Rivera");
    await expect(menu).toContainText(ALEX.email);
    await menu.getByRole("menuitem", { name: "Sign out" }).click();

    await expect(page.getByRole("heading", SIGN_IN)).toBeVisible();
    await expect(page.getByRole("navigation")).toHaveCount(0);
    await expect(page).toHaveURL(/\/organizations$/);
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
    expect(await page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith("sb-")))).toEqual([]);

    // Signing in as someone else shows them, with nothing of Alex's screens kept.
    await signInThroughScreen(page, JORDAN.email);
    await expect(menuButton).toHaveText("J");
    await expect(menuButton).toHaveAttribute("title", JORDAN.email);
    await menuButton.click();
    await expect(page.getByRole("menu")).toContainText(JORDAN.email);
  });

  test("the API refuses every request without a token", async ({ request }) => {
    for (const route of ["/me", "/meta", "/organizations", "/dashboard"]) {
      const reply = await request.get(`${API}${route}`);
      expect(reply.status(), route).toBe(401);
      expect(await reply.json()).toEqual({ detail: "Sign in first." });
    }
  });
});

test("a refresh and a new tab keep you signed in", async ({ page, context }) => {
  await page.goto("/organizations");
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { level: 1, name: "Organizations" })).toBeVisible();

  const another = await context.newPage();
  await another.goto("/deals");
  await expect(another.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();
});

test("a session the backend refuses returns to the sign-in screen at the same address", async ({
  page,
  expectConsoleError,
}) => {
  expectConsoleError(/status of 401/);
  await page.goto("/deals");
  await expect(page.getByRole("heading", { level: 1, name: "Deals" })).toBeVisible();

  // As if the person had been removed: the token this browser holds is no longer accepted.
  await page.evaluate(() => {
    const key = Object.keys(localStorage).find((name) => /^sb-.*-auth-token$/.test(name))!;
    const session = JSON.parse(localStorage.getItem(key)!);
    localStorage.setItem(key, JSON.stringify({ ...session, access_token: `${session.access_token}x` }));
  });
  await page.getByRole("navigation", { name: "Sections" }).getByRole("link", { name: "Contacts" }).click();

  await expect(page.getByRole("heading", SIGN_IN)).toBeVisible();
  await expect(page).toHaveURL(/\/contacts$/);
  await expect(page.getByRole("navigation")).toHaveCount(0);
});
