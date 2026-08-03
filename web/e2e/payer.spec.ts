import { test, expect } from "@playwright/test";

test("payer: landing is leak-proof, reveals amount only after the gesture", async ({ page }) => {
  let detailsCalls = 0;
  await page.route("**/details", (r) => {
    detailsCalls += 1;
    return r.fulfill({ json: { amount_minor: 50000, currency: "AED", payee_alias: "ra***upi", payee_name: null, purpose: "design works", terms_hash: "t" } });
  });

  await page.goto("/i/TOK");
  await expect(page.getByText(/received a payment request/i)).toBeVisible();
  await expect(page.getByText(/AED 500/)).toHaveCount(0);
  expect(detailsCalls).toBe(0); // nothing sensitive fetched on load

  await page.getByRole("button", { name: /review details/i }).click();
  await expect(page.getByText("AED 500.00")).toBeVisible();
  await expect(page.getByText("ra***upi")).toBeVisible();
});
