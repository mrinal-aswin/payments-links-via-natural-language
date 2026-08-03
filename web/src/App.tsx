import { Routes, Route, NavLink } from "react-router-dom";
import { ThemeToggle } from "./theme";
import Author from "./pages/Author";
import Dashboard from "./pages/Dashboard";
import Payer from "./pages/Payer";
import { Button, StatusBadge, FlagChip, AmountDisplay, CopyField, Card, useToast } from "./ui";

const navStyle = ({ isActive }: { isActive: boolean }) => ({
  textDecoration: "none",
  color: isActive ? "var(--brand)" : "var(--muted)",
});

function Header() {
  return (
    <header>
      <div className="bar">
        <div className="mark" aria-hidden="true">
          <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinecap="round">
            <path d="M9 15l6-6M8.5 8.5l1-1a4 4 0 015.7 5.7l-1 1M15.5 15.5l-1 1a4 4 0 01-5.7-5.7l1-1" />
          </svg>
        </div>
        <div className="word">Collect<small>payment links from plain words</small></div>
        <nav className="row" style={{ marginLeft: 14, gap: 12, fontSize: 14, fontWeight: 600 }}>
          <NavLink to="/" style={navStyle} end>New</NavLink>
          <NavLink to="/dashboard" style={navStyle}>Session</NavLink>
          <NavLink to="/kit" style={navStyle}>Kit</NavLink>
        </nav>
        <div className="spacer" />
        <ThemeToggle />
      </div>
    </header>
  );
}

function Kit() {
  const toast = useToast();
  return (
    <div style={{ padding: "32px 0" }} className="stack">
      <h2 style={{ fontSize: 26, fontWeight: 300, letterSpacing: "-0.26px" }}>Component kit</h2>
      <Card className="stack">
        <div className="label" style={{ margin: 0 }}>Buttons</div>
        <div className="row" style={{ flexWrap: "wrap" }}>
          <Button>Primary</Button><Button variant="secondary">Secondary</Button><Button variant="ghost">Ghost</Button><Button variant="danger">Danger</Button>
        </div>
      </Card>
      <Card className="stack">
        <div className="label" style={{ margin: 0 }}>Status</div>
        <div className="chips">{["created", "collecting", "succeeded", "failed", "expired"].map((s) => <StatusBadge key={s} status={s} />)}</div>
        <div className="label" style={{ margin: "6px 0 0" }}>Parser flags</div>
        <div className="chips">{["currency_assumed_aed", "amount_large", "alias_unverified"].map((c) => <FlagChip key={c} flag={{ code: c, field: "x" }} />)}</div>
      </Card>
      <Card className="stack">
        <div className="label" style={{ margin: 0 }}>Amount + copy</div>
        <AmountDisplay minor={50000} currency="AED" />
        <CopyField value="pay.example.com/i/7Gf3Qb9xK2mR4nT8vW1yZ" onCopy={() => toast("Link copied")} />
      </Card>
    </div>
  );
}

export default function App() {
  return (
    <>
      <Header />
      <main className="wrap">
        <Routes>
          <Route path="/" element={<Author />} />
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/i/:token" element={<Payer />} />
          <Route path="/kit" element={<Kit />} />
        </Routes>
      </main>
    </>
  );
}
