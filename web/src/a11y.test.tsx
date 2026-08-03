import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import App from "./App";
import { ApiProvider, httpApi } from "./lib/api";
import { SessionProvider } from "./session";
import { ToastProvider } from "./ui";

function renderApp(route = "/") {
  return render(
    <MemoryRouter initialEntries={[route]}>
      <ApiProvider api={httpApi("")}><SessionProvider><ToastProvider><App /></ToastProvider></SessionProvider></ApiProvider>
    </MemoryRouter>,
  );
}

describe("accessibility", () => {
  it("has a main landmark + navigation, and named theme toggle + instruction field", () => {
    renderApp("/");
    expect(screen.getByRole("main")).toBeInTheDocument();
    expect(screen.getByRole("navigation")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /toggle light and dark theme/i })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /payment instruction/i })).toBeInTheDocument();
  });

  it("the payer landing (dark shell) exposes an accessible primary action and no sensitive text", () => {
    renderApp("/i/TOK");
    expect(screen.getByRole("button", { name: /review details/i })).toBeInTheDocument();
    // leak-proof: nothing sensitive rendered before the gesture
    expect(screen.queryByText(/AED/)).toBeNull();
  });
});
