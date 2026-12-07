import { existsSync } from "node:fs";
import { expect, test } from "./fixtures";
import { seed, startServer, tempDb } from "./support/server";
import { panel, rows, search, submitPanel } from "./support/ui";

const PORT = 8124;

test("[G2] [G3] [X3] a change survives a restart; reseeding brings the sample data back and keeps a backup", async ({ page }) => {
  test.setTimeout(120_000);
  const db = tempDb();
  let app = await startServer(PORT, db);
  try {
    await page.goto(`${app.url}/organizations`);
    await expect(rows(page).first()).toBeVisible();
    const sampleCount = await rows(page).count();
    await page.getByRole("button", { name: "Add organization" }).click();
    await submitPanel(page, { Name: "Restart Test Co" }, "Add organization");
    await expect(rows(page)).toHaveCount(sampleCount + 1);

    await app.stop();
    app = await startServer(PORT, db);
    await page.goto(`${app.url}/organizations`);
    await search(page, "Search organizations", "Restart Test");
    await expect(rows(page)).toHaveCount(1);

    // Without --yes and no one to answer, nothing changes.
    const refused = seed(db, []);
    expect(refused.status).toBe(0);
    expect(existsSync(`${db}.bak`)).toBe(false);

    const result = seed(db, ["--yes"]);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain(`${db}.bak`);
    expect(existsSync(`${db}.bak`)).toBe(true);

    await page.reload();
    await expect(rows(page).first()).toBeVisible();
    await search(page, "Search organizations", "");
    await expect(rows(page)).toHaveCount(sampleCount);
    await search(page, "Search organizations", "Restart Test");
    await expect(rows(page)).toHaveCount(0);
    void panel;
  } finally {
    await app.stop();
  }
});
