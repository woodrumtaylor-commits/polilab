import { expect, test } from "@playwright/test";

test("the landing page opens the workspace without an account", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toContainText("statistics lab");
  await page.getByRole("link", { name: "Try it now, no account needed" }).first().click();
  await expect(page).toHaveURL(/\/explore/);
  await expect(page.getByRole("tab", { name: "Crosstab" })).toBeVisible();
});

test("a crosstab of real data shows the reading, the table and the R code", async ({ page }) => {
  await page.goto("/explore?dataset=cps2024&a=crosstab&row=voted&col=age4");

  await expect(page.getByRole("heading", { name: "What this shows" })).toBeVisible();
  await expect(page.getByText(/People aged 65 or older were much more likely than people aged 18-29 to vote/)).toBeVisible();

  const table = page.getByRole("table", { name: /Voted in the November 2024 election by Age group/ });
  await expect(table.getByRole("row", { name: /^Voted \d/ })).toContainText("61.9%");
  await expect(table.getByRole("row", { name: /^Voted \d/ })).toContainText("84.9%");

  await page.getByRole("button", { name: /R code/ }).click();
  await expect(page.getByText("svydesign(", { exact: false }).first()).toBeVisible();
});

test("the analysis is kept in the link, so Back returns to the previous one", async ({ page }) => {
  await page.goto("/explore?dataset=cps2024&a=crosstab&row=voted&col=age4");
  await expect(page.getByRole("heading", { name: "What this shows" })).toBeVisible();
  await page.getByRole("button", { name: "Swap outcome and groups to compare" }).click();
  await expect(page).toHaveURL(/row=age4/);
  await page.goBack();
  await expect(page).toHaveURL(/row=voted/);
  await expect(page.getByRole("table", { name: /Voted in the November 2024 election by Age group/ })).toBeVisible();
});

test("the states file is described as states, with a correlation and a caution about individuals", async ({ page }) => {
  await page.goto("/explore?dataset=states2024&a=correlation&x=college_pct&y=turnout");
  await expect(page.getByRole("button", { name: /About the data/ })).toContainText("51 states");
  await expect(page.getByText(/a strong relationship \(r = \.56\)/)).toBeVisible();
  await expect(page.getByText(/These rows are states, not a random sample of people/)).toBeVisible();
});

test("pages for signed-in users send visitors to the sign-in page", async ({ page }) => {
  await page.goto("/instructor");
  await expect(page).toHaveURL(/\/login\?next=%2Finstructor/);
  await page.goto("/student");
  await expect(page).toHaveURL(/\/login\?next=%2Fstudent/);
});
