import { createContext, useContext, useRef, useState, type ButtonHTMLAttributes, type ReactNode, type TextareaHTMLAttributes } from "react";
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
