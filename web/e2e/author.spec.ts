import { test, expect } from "@playwright/test";

test("author: parse -> review -> create shows the link", async ({ page }) => {
  await page.route("**/parse", (r) =>
    r.fulfill({ json: { ok: true, decision: "confirm", charge: { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" }, purpose: "design works", expiresIn: 86400 }, flags: [] } }),
  );
  await page.route("**/v1/payment-intents", (r) =>
    r.fulfill({ status: 201, json: { id: "pi_1", status: "created", amount_minor: 50000, currency: "AED", management_token: "mgmt_x", link: { url: "https://pay.example.com/i/TOK", token: "TOK", expires_at: "" } } }),
  );

  await page.goto("/");
  await page.getByRole("button", { name: /parse instruction/i }).click();
  await expect(page.getByText("AED 500.00")).toBeVisible();
  await page.getByRole("button", { name: /create link/i }).click();
  await expect(page.getByText("https://pay.example.com/i/TOK")).toBeVisible();
});
