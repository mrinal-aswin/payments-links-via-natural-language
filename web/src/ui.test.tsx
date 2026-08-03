import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { Button, StatusBadge, AmountDisplay, FlagChip } from "./ui";
import { formatMinor } from "./lib/api";

describe("component kit", () => {
  it("formatMinor renders integer minor units with the currency exponent", () => {
    expect(formatMinor(50000, "AED")).toBe("AED 500.00");
    expect(formatMinor(500, "JPY")).toBe("JPY 500");
    expect(formatMinor(1500, "KWD")).toBe("KWD 1.500");
  });

  it("Button renders children and fires onClick", async () => {
    const fn = vi.fn();
    render(<Button onClick={fn}>Go</Button>);
    await userEvent.click(screen.getByRole("button", { name: "Go" }));
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it("StatusBadge shows a human-readable status", () => {
    render(<StatusBadge status="succeeded" />);
    expect(screen.getByText("succeeded")).toBeInTheDocument();
  });

  it("AmountDisplay formats minor units", () => {
    render(<AmountDisplay minor={50000} currency="AED" />);
    expect(screen.getByText("AED 500.00")).toBeInTheDocument();
  });

  it("FlagChip surfaces the flag code", () => {
    render(<FlagChip flag={{ code: "currency_assumed_aed", field: "currency" }} />);
    expect(screen.getByText(/currency assumed aed/)).toBeInTheDocument();
  });
});
