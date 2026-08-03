import { Routes, Route, NavLink } from "react-router-dom";
import { ThemeToggle } from "./theme";
import Author from "./pages/Author";
import Dashboard from "./pages/Dashboard";
import Payer from "./pages/Payer";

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
        </nav>
        <div className="spacer" />
        <ThemeToggle />
      </div>
    </header>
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
        </Routes>
      </main>
    </>
  );
}
