import type { Page } from "@playwright/test";

import { expect, test } from "./fixtures";
import { addContact, addLinkedDeal, addOrganization, resetToSampleData } from "./helpers";

test.beforeAll(resetToSampleData);

function box(page: Page) {
  return page.getByRole("combobox", { name: "Search organizations, contacts and deals", exact: true });
}

function list(page: Page) {
  return page.getByRole("listbox");
}

test("finds an organization, a contact and a deal by part of a name, in any case, and opens the one picked", async ({ page }) => {
  await page.goto("/pipeline");
  await box(page).fill("PINE");
  await expect(list(page).getByRole("option", { name: /Harbor & Pine/ }).first()).toBeVisible();

  await box(page).fill("am carter");
  await list(page).getByRole("option", { name: /Sam Carter/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Sam Carter" })).toBeVisible();
  await expect(box(page)).toHaveValue("");
  await expect(list(page)).toHaveCount(0);

  await box(page).fill("support PLAN");
  await list(page).getByRole("option", { name: /Annual support plan/ }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Annual support plan" })).toBeVisible();
});

test("finds a name with accented letters typed in another case", async ({ page, request }) => {
  await addContact(request, "Zoë Lindqvist", (await addOrganization(request, "Fjord Analytics")).id);
  await page.goto("/");
  await box(page).fill("ZOË");
  await expect(list(page).getByRole("option", { name: /Zoë Lindqvist/ })).toBeVisible();
});

test("Search all opens the table with its search box filled in", async ({ page, request }) => {
  for (let number = 1; number <= 6; number += 1) await addOrganization(request, `Quokka Holdings ${number}`);
  await page.goto("/");
  await box(page).fill("quokka");
  await expect(list(page).getByRole("option", { name: /Quokka Holdings/ })).toHaveCount(5);
  await list(page).getByText('Search all organizations for "quokka"').click();
  await expect(page).toHaveURL(/\/organizations\?q=quokka$/);
  await expect(page.getByRole("searchbox")).toHaveValue("quokka");
  await expect(page.locator("tbody tr")).toHaveCount(6);
});

test("works by keyboard alone, from / to Enter, and Escape clears it", async ({ page, request }) => {
  const { deal } = await addLinkedDeal(request, "Keyboard Kiwi");
  await page.goto("/organizations");
  await page.keyboard.press("/");
  await expect(box(page)).toBeFocused();
  await page.keyboard.type("keyboard kiwi");
  // The organization, its contact, then the deal: the deal is third.
  await expect(list(page).getByRole("option")).toHaveCount(3);
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(new RegExp(`/deals/${deal.id}$`));

  await page.keyboard.press("/");
  await page.keyboard.type("kiwi");
  await expect(list(page)).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(box(page)).toHaveValue("");
  await expect(list(page)).toHaveCount(0);
});

test("says when nothing matches, and is there on a not-found page too", async ({ page }) => {
  await page.goto("/no-such-page");
  await box(page).fill("xyzzy nothing");
  await expect(list(page)).toContainText('No matches for "xyzzy nothing".');
});

test("% and _ are searched for as themselves", async ({ page, request }) => {
  await addOrganization(request, "100% Juice Co");
  await page.goto("/");
  await box(page).fill("%");
  await expect(list(page).getByRole("option")).toHaveCount(1);
  await expect(list(page).getByRole("option", { name: /100% Juice Co/ })).toBeVisible();

  await addOrganization(request, "Snake_Case Studio");
  await box(page).fill("_");
  await expect(list(page).getByRole("option")).toHaveCount(1);
  await expect(list(page).getByRole("option", { name: /Snake_Case Studio/ })).toBeVisible();
});
