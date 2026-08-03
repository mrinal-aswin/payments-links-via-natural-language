import { createContext, useContext, useEffect, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
import { formatMinor, type ParseFlag } from "./lib/api";

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary" | "ghost" | "danger";
  block?: boolean;
  sm?: boolean;
};
export function Button({ variant = "primary", block, sm, className = "", children, ...rest }: BtnProps) {
  return (
    <button className={`btn ${variant} ${block ? "block" : ""} ${sm ? "sm" : ""} ${className}`.trim()} {...rest}>
      {children}
    </button>
  );
}

export function Card({ tint, children, className = "", ...rest }: { tint?: boolean; children: ReactNode; className?: string } & React.HTMLAttributes<HTMLDivElement>) {
  return <div className={`card ${tint ? "tint" : ""} ${className}`.trim()} {...rest}>{children}</div>;
}

const STATUS_CLASS: Record<string, string> = {
  created: "b-neutral", link_opened: "b-neutral", collecting: "b-wait", pending: "b-wait",
  succeeded: "b-ok", failed: "b-bad", expired: "b-neutral", canceled: "b-neutral",
};
export function StatusBadge({ status }: { status: string }) {
  return <span className={`badge ${STATUS_CLASS[status] ?? "b-neutral"}`}>{status.replace(/_/g, " ")}</span>;
}

export function FlagChip({ flag }: { flag: ParseFlag }) {
  return <span className="flag" title={flag.note ?? flag.code}>⚠ {flag.code.replace(/_/g, " ")}</span>;
}

export function AmountDisplay({ minor, currency }: { minor: number; currency: string }) {
  return <span className="amount tnum">{formatMinor(minor, currency)}</span>;
}

export function CopyField({ value, mono = true, onCopy }: { value: string; mono?: boolean; onCopy?: (v: string) => void }) {
  return (
    <div className="copyfield">
      <span className={mono ? "mono" : ""}>{value}</span>
      <button
        className="icobtn"
        aria-label="Copy"
        onClick={() => { try { navigator.clipboard?.writeText(value); } catch { /* ignore */ } onCopy?.(value); }}
      >⧉</button>
    </div>
  );
}

export function TextArea({ label, ...rest }: { label?: string } & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <label className="stack" style={{ gap: 6 }}>
      {label && <span className="label" style={{ margin: 0 }}>{label}</span>}
      <textarea {...rest} />
    </label>
  );
}

// --- Toast ---
const ToastCtx = createContext<(m: string) => void>(() => {});
export function ToastProvider({ children }: { children: ReactNode }) {
  const [msg, setMsg] = useState("");
  const [show, setShow] = useState(false);
  const t = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const toast = (m: string) => { setMsg(m); setShow(true); clearTimeout(t.current); t.current = setTimeout(() => setShow(false), 1600); };
  return (
    <ToastCtx.Provider value={toast}>
      {children}
      <div className={`toast ${show ? "show" : ""}`} role="status" aria-live="polite">{msg}</div>
    </ToastCtx.Provider>
  );
}
export function useToast() { return useContext(ToastCtx); }

// --- Stylized QR (decorative placeholder, deterministic from the link) ---
function mulberry(a: number) {
  return function () { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function QRCanvas({ value, size = 112 }: { value: string; size?: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return; // jsdom has no canvas; render the element, skip drawing
    const N = 25, cell = size / N;
    ctx.clearRect(0, 0, size, size);
    let seed = 7; for (const ch of value) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
    const rnd = mulberry(seed || 7);
    ctx.fillStyle = "#0B1430";
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (rnd() > 0.52) ctx.fillRect(x * cell, y * cell, cell * 0.92, cell * 0.92);
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, cell * 8, cell * 8); ctx.fillRect(size - cell * 8, 0, cell * 8, cell * 8); ctx.fillRect(0, size - cell * 8, cell * 8, cell * 8);
    const finder = (px: number, py: number) => { ctx.fillStyle = "#0B1430"; ctx.fillRect(px, py, cell * 7, cell * 7); ctx.fillStyle = "#fff"; ctx.fillRect(px + cell, py + cell, cell * 5, cell * 5); ctx.fillStyle = "#2F6BFF"; ctx.fillRect(px + cell * 2, py + cell * 2, cell * 3, cell * 3); };
    finder(0, 0); finder(size - cell * 7, 0); finder(0, size - cell * 7);
  }, [value, size]);
  return <canvas ref={ref} width={size} height={size} style={{ width: size, height: size, borderRadius: 12, background: "#fff", boxShadow: "var(--shadow-sm)" }} aria-label="QR code to pay" />;
}

