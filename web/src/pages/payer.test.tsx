import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import Payer from "./Payer";
import { ApiProvider, type Api } from "../lib/api";
import { ToastProvider } from "../ui";

const DETAILS = { amount_minor: 50000, currency: "AED", payee_alias: "ra***upi", payee_name: null, purpose: "design works", terms_hash: "th_1" };

function fakeApi(over: Partial<Api> = {}): Api {
  return {
    parse: async () => ({ ok: false, reasons: [] }),
    createIntent: async () => ({ id: "pi_1", status: "created", amount_minor: 0, currency: "AED", management_token: "", link: { url: "", token: "", expires_at: "" } }),
    resolve: async () => ({ ok: true }),
    details: async () => DETAILS,
    collect: async () => ({ statusCode: 202, id: "pi_1", status: "collecting", attempt: { status: "pending" } }),
    status: async () => ({ id: "pi_1", status: "succeeded", attempt: { id: "col", status: "succeeded" } }),
    cancel: async () => true,
    revoke: async () => true,
    authStart: async () => ({ challengeId: "chal_1" }),
    authVerify: async () => ({ session: "psess_1" }),
    ...over,
  };
}

function renderPayer(api: Api, token = "TOK") {
  return render(
    <MemoryRouter initialEntries={[`/i/${token}`]}>
      <ApiProvider api={api}><ToastProvider>
        <Routes><Route path="/i/:token" element={<Payer />} /></Routes>
      </ToastProvider></ApiProvider>
    </MemoryRouter>,
  );
}

describe("Payer flow — leak-proof", () => {
  it("landing shows nothing sensitive and does NOT fetch details until the gesture", async () => {
    const details = vi.fn(async () => DETAILS);
    renderPayer(fakeApi({ details }));
    expect(screen.getByText(/received a payment request/i)).toBeInTheDocument();
    expect(screen.queryByText(/AED 500/)).toBeNull();
    expect(details).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: /review details/i }));
    expect(await screen.findByText("AED 500.00")).toBeInTheDocument();
    expect(screen.getByText("ra***upi")).toBeInTheDocument();
    expect(details).toHaveBeenCalledTimes(1);
  });

  it("confirm -> collect -> poll shows the succeeded result", async () => {
    renderPayer(fakeApi());
    await userEvent.click(screen.getByRole("button", { name: /review details/i }));
    await userEvent.click(await screen.findByRole("button", { name: /confirm & pay/i }));
    expect(await screen.findByText(/payment succeeded/i)).toBeInTheDocument();
  });

  it("an unavailable link shows the uniform not-found state", async () => {
    renderPayer(fakeApi({ details: async () => null }));
    await userEvent.click(screen.getByRole("button", { name: /review details/i }));
    expect(await screen.findByText(/isn't available/i)).toBeInTheDocument();
  });

  it("payer auth: a 401 triggers the OTP step, then completes", async () => {
    let calls = 0;
    const collect: Api["collect"] = async () => {
      calls += 1;
      return calls === 1 ? { statusCode: 401 } : { statusCode: 202, id: "pi_1", status: "collecting", attempt: { status: "pending" } };
    };
    renderPayer(fakeApi({ collect }));
    await userEvent.click(screen.getByRole("button", { name: /review details/i }));
    await userEvent.click(await screen.findByRole("button", { name: /confirm & pay/i }));
    await userEvent.type(await screen.findByLabelText(/one-time code/i), "000000");
    await userEvent.click(screen.getByRole("button", { name: /verify & pay/i }));
    expect(await screen.findByText(/payment succeeded/i)).toBeInTheDocument();
  });
});
