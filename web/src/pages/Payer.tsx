import { useState } from "react";
import { useParams } from "react-router-dom";
import { useApi, type Details } from "../lib/api";
import { Button, Card, AmountDisplay, useToast } from "../ui";

type Step = "landing" | "review" | "otp" | "result" | "notfound";

function LockIcon() {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><rect x="4" y="10" width="16" height="10" rx="2" /><path d="M8 10V7a4 4 0 018 0v3" /></svg>;
}

export default function Payer() {
  const { token = "" } = useParams();
  const api = useApi();
  const toast = useToast();
  const [step, setStep] = useState<Step>("landing");
  const [details, setDetails] = useState<Details | null>(null);
  const [busy, setBusy] = useState(false);
  const [session, setSession] = useState<string | undefined>(undefined);
  const [challengeId, setChallengeId] = useState("");
  const [code, setCode] = useState("");
  const [intentId, setIntentId] = useState("");
  const [result, setResult] = useState("");

  // NOTE: details are fetched ONLY on the explicit gesture — never on mount. Leak-proof.
  async function onReveal() {
    setBusy(true);
    try {
      const d = await api.details(token);
      if (!d) { setStep("notfound"); return; }
      setDetails(d);
      setStep("review");
    } finally { setBusy(false); }
  }

  async function doCollect(sess?: string) {
    if (!details) return;
    const r = await api.collect(token, details.terms_hash, sess);
    if (r.statusCode === 401) { const s = await api.authStart(token); setChallengeId(s.challengeId); setStep("otp"); return; }
    if (r.statusCode === 409) { setResult("terms_changed"); setStep("result"); return; }
    if (r.statusCode !== 202) { setResult("failed"); setStep("result"); return; }
    const id = r.id ?? "";
    setIntentId(id);
    const s = id ? await api.status(id) : null;
    setResult(s ? s.status : "collecting");
    setStep("result");
  }

  async function onConfirm() { setBusy(true); try { await doCollect(session); } finally { setBusy(false); } }
  async function onVerify() {
    setBusy(true);
    try {
      const v = await api.authVerify(token, challengeId, code);
      if (!v) { toast("Wrong code"); return; }
      setSession(v.session);
      await doCollect(v.session);
    } finally { setBusy(false); }
  }
  async function recheck() { if (!intentId) return; const s = await api.status(intentId); setResult(s.status); }

  return (
    <div style={{ padding: "40px 0", display: "grid", placeItems: "center" }}>
      <div className="frame dark" style={{ maxWidth: 400, width: "100%" }}>
        <div className="fbar"><span className="dot" /><span className="mono" style={{ fontSize: 12 }}>pay.example.com/i/{token.slice(0, 6)}…</span></div>
        <div className="fbody">
          {step === "landing" && (
            <div className="lockcard">
              <div className="glyph"><LockIcon /></div>
              <h3>You've received a payment request</h3>
              <p className="muted">The amount and recipient stay hidden until you choose to view them.</p>
              <Button disabled={busy} onClick={onReveal} style={{ maxWidth: 220, margin: "0 auto" }}>Review details</Button>
              <div className="privacy">No amount, name, or purpose is in this page or its link.</div>
            </div>
          )}

          {step === "review" && details && (
            <div className="stack">
              <div className="stepper"><b>Review</b><i />Confirm<i />Done</div>
              <Card>
                <div className="kv"><span className="k">Amount</span><span className="v"><AmountDisplay minor={details.amount_minor} currency={details.currency} /></span></div>
                <div className="kv"><span className="k">To</span><span className="v mono">{details.payee_alias}</span></div>
                <div className="kv"><span className="k">For</span><span className="v">{details.purpose ?? "—"}</span></div>
              </Card>
              <Button block disabled={busy} onClick={onConfirm}>Confirm &amp; pay</Button>
              <div className="privacy">Terms are locked — what you see is what's charged.</div>
            </div>
          )}

          {step === "otp" && (
            <div className="stack">
              <div className="label" style={{ margin: 0 }}>Enter the code we sent you</div>
              <input className="field" inputMode="numeric" value={code} onChange={(e) => setCode(e.target.value)} placeholder="000000" aria-label="One-time code" />
              <Button block disabled={busy || !code} onClick={onVerify}>Verify &amp; pay</Button>
            </div>
          )}

          {step === "result" && <ResultView result={result} onRecheck={recheck} />}

          {step === "notfound" && (
            <div className="lockcard">
              <div className="glyph" style={{ background: "var(--danger-bg)", color: "var(--danger)" }}><LockIcon /></div>
              <h3>This link isn't available</h3>
              <p className="muted">It may have expired, been revoked, or never existed.</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ResultView({ result, onRecheck }: { result: string; onRecheck: () => void }) {
  if (result === "succeeded")
    return <div className="lockcard"><div className="glyph" style={{ background: "var(--success-bg)", color: "var(--success)", fontSize: 24 }}>✓</div><h3>Payment succeeded</h3><p className="muted">Confirmed by a signed settlement.</p></div>;
  if (result === "terms_changed")
    return <div className="lockcard"><div className="glyph" style={{ background: "var(--danger-bg)", color: "var(--danger)", fontSize: 24, fontWeight: 800 }}>!</div><h3>The terms changed</h3><p className="muted">This request was updated — ask for a fresh link.</p></div>;
  if (result === "failed")
    return <div className="lockcard"><div className="glyph" style={{ background: "var(--danger-bg)", color: "var(--danger)", fontSize: 24, fontWeight: 800 }}>!</div><h3>Couldn't complete</h3><p className="muted">Nothing was charged.</p></div>;
  return (
    <div className="lockcard">
      <div className="glyph" style={{ background: "var(--warning-bg)" }}><span className="badge b-wait" style={{ padding: "4px 9px" }}>pending</span></div>
      <h3>Requesting payment…</h3>
      <p className="muted">We never say "paid" until the rail confirms.</p>
      <Button variant="secondary" onClick={onRecheck} style={{ maxWidth: 180, margin: "0 auto" }}>Check status</Button>
    </div>
  );
}
