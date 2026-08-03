import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import Author from "./Author";
import { ApiProvider, type Api } from "../lib/api";
import { SessionProvider } from "../session";
import { ToastProvider } from "../ui";

function fakeApi(over: Partial<Api> = {}): Api {
  return {
    parse: async () => ({ ok: true, decision: "confirm", charge: { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi", name: "Ranjith" }, purpose: "design works", expiresIn: 86400 }, flags: [] }),
    createIntent: async () => ({ id: "pi_1", status: "created", amount_minor: 50000, currency: "AED", management_token: "mgmt_secret", link: { url: "https://pay.example.com/i/TOK", token: "TOK", expires_at: "2026-08-04T00:00:00Z" } }),
    resolve: async () => ({ ok: true }),
    details: async () => null,
    collect: async () => ({ statusCode: 202 }),
    status: async () => ({ id: "pi_1", status: "created", attempt: null }),
    cancel: async () => true,
    revoke: async () => true,
    authStart: async () => ({ challengeId: "c" }),
    authVerify: async () => ({ session: "s" }),
    ...over,
  };
}

function renderAuthor(api: Api) {
  return render(
    <MemoryRouter>
      <ApiProvider api={api}><SessionProvider><ToastProvider><Author /></ToastProvider></SessionProvider></ApiProvider>
    </MemoryRouter>,
  );
}

describe("Author flow", () => {
  it("parse -> review -> create shows the link + management token", async () => {
    renderAuthor(fakeApi());
    await userEvent.click(screen.getByRole("button", { name: /parse instruction/i }));
    expect(await screen.findByText("AED 500.00")).toBeInTheDocument();
    expect(screen.getByText("ranjit@upi")).toBeInTheDocument();
    await userEvent.click(screen.getByRole("button", { name: /create link/i }));
    expect(await screen.findByText("https://pay.example.com/i/TOK")).toBeInTheDocument();
    expect(screen.getByText("mgmt_secret")).toBeInTheDocument();
  });

  it("force-confirm disables Create until the flags are acknowledged", async () => {
    renderAuthor(fakeApi({ parse: async () => ({ ok: true, decision: "force_confirm", charge: { amountMinor: 50000, currency: "AED", payee: { rail: "GENERIC_AED", alias: "ranjit@upi" }, expiresIn: 86400 }, flags: [{ code: "currency_assumed_aed", field: "currency" }] }) }));
    await userEvent.click(screen.getByRole("button", { name: /parse instruction/i }));
    const create = await screen.findByRole("button", { name: /create link/i });
    expect(create).toBeDisabled();
    await userEvent.click(screen.getByRole("checkbox"));
    expect(create).toBeEnabled();
  });

  it("a refusal shows reasons and no Create button", async () => {
    renderAuthor(fakeApi({ parse: async () => ({ ok: false, reasons: [{ code: "amount_ambiguous", field: "amountMinor", message: "multiple amounts found" }] }) }));
    await userEvent.click(screen.getByRole("button", { name: /parse instruction/i }));
    expect(await screen.findByText(/multiple amounts found/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /create link/i })).toBeNull();
  });
});
