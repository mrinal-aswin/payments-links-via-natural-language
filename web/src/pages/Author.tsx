import { useState } from "react";
import { useApi, type ParseResult, type Created } from "../lib/api";
import { useSession } from "../session";
import { Button, Card, FlagChip, AmountDisplay, CopyField, TextArea, QRCanvas, useToast } from "../ui";

const EXAMPLE = "Collect AED 500 from ranjith, whose Id is ranjit@upi for design works";
// Presets that parse on the deterministic RULES alone (each has an explicit payee handle + amount),
// so picking one and hitting Parse never needs the LLM. Keep them rules-parseable when editing.
const CHIPS = [
  "Collect AED 120 from sara, id sara@okaxis, for tutoring",
  "Collect AED 1,500 to rent@ybl for rent",
  "Collect AED 40 from chai@upi for chai",
];

export default function Author() {
  const api = useApi();
  const toast = useToast();
  const session = useSession();
  const [text, setText] = useState(EXAMPLE);
  const [parsed, setParsed] = useState<ParseResult | null>(null);
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);

  async function onParse() {
    setBusy(true);
    try { setParsed(await api.parse(text)); setAck(false); setCreated(null); }
    finally { setBusy(false); }
  }
  async function onCreate() {
    if (!parsed?.ok) return;
    setBusy(true);
    try {
      const c = await api.createIntent(parsed.charge);
      setCreated(c);
      session.add({ id: c.id, token: c.link.token, mgmt: c.management_token, amountMinor: c.amount_minor, currency: c.currency, status: c.status });
      toast("Link created");
    } finally { setBusy(false); }
  }
  async function onRevoke() {
    if (!created) return;
    const ok = await api.revoke(created.id, created.management_token);
    toast(ok ? "Link revoked" : "Revoke failed");
    if (ok) session.update(created.id, "canceled");
  }

  const forceConfirm = parsed?.ok === true && parsed.decision === "force_confirm";

  return (
    <div style={{ padding: "36px 0", maxWidth: 560 }} className="stack">
      <div><div className="eyebrow">New request</div><h1 style={{ fontSize: 40, fontWeight: 300, letterSpacing: "-1px", margin: "8px 0 0" }}>Describe it in plain words.</h1></div>

      <Card className="stack">
        <TextArea label="Instruction" rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Payment instruction" />
        <div className="chips">{CHIPS.map((c) => <button key={c} className="chip" onClick={() => setText(c)}>{c}</button>)}</div>
        <Button block disabled={busy || !text.trim()} onClick={onParse}>Parse instruction</Button>
      </Card>

      {parsed && !parsed.ok && (
        <Card className="stack">
          <div className="label" style={{ margin: 0, color: "var(--danger)" }}>Couldn't create a request</div>
          {parsed.reasons.map((r) => <div key={r.code + r.field} className="muted">• {r.message}</div>)}
        </Card>
      )}

      {parsed?.ok && !created && (
        <Card className="stack">
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div className="label" style={{ margin: 0 }}>Review before creating</div>
            {forceConfirm ? <span className="badge b-wait">check flags</span> : <span className="badge b-ok">ready</span>}
          </div>
          <div>
            <div className="kv"><span className="k">Amount</span><span className="v"><AmountDisplay minor={parsed.charge.amountMinor} currency={parsed.charge.currency} /></span></div>
            <div className="kv"><span className="k">To</span><span className="v"><span className="mono">{parsed.charge.payee.alias}</span>{parsed.charge.payee.name ? ` · ${parsed.charge.payee.name}` : ""}</span></div>
            <div className="kv"><span className="k">For</span><span className="v">{parsed.charge.purpose ?? "—"}</span></div>
            <div className="kv"><span className="k">Expires</span><span className="v">in {Math.round((parsed.charge.expiresIn ?? 86400) / 3600)}h · single use</span></div>
          </div>
          {parsed.flags.length > 0 && <div className="chips">{parsed.flags.map((f) => <FlagChip key={f.code} flag={f} />)}</div>}
          {forceConfirm && (
            <label className="row" style={{ alignItems: "center", gap: 8, fontSize: 13 }}>
              <input type="checkbox" checked={ack} onChange={(e) => setAck(e.target.checked)} /> I've reviewed the flagged fields above
            </label>
          )}
          <div className="row">
            <Button block disabled={busy || (forceConfirm && !ack)} onClick={onCreate}>Create link</Button>
            <Button variant="ghost" onClick={() => setParsed(null)}>Edit</Button>
          </div>
          <p className="muted" style={{ fontSize: 11.5, margin: 0 }}>Nothing is created until you tap Create — the parse only proposes.</p>
        </Card>
      )}

      {created && (
        <Card className="stack">
          <div style={{ display: "flex", gap: 13, alignItems: "flex-start", flexWrap: "wrap" }}>
            <div className="stack" style={{ flex: 1, minWidth: 220, gap: 10 }}>
              <div><div className="label">Shareable link</div><CopyField value={created.link.url} onCopy={() => toast("Link copied")} /></div>
              <a className="btn secondary sm" style={{ textDecoration: "none" }} target="_blank" rel="noreferrer"
                 href={`https://wa.me/?text=${encodeURIComponent("You've received a payment request: " + created.link.url)}`}>Share on WhatsApp</a>
            </div>
            <QRCanvas value={created.link.url} />
          </div>
          <div className="mgmt">
            <div className="t">⚠ Save your management token — shown once</div>
            <CopyField value={created.management_token} onCopy={() => toast("Management token copied")} />
            <p style={{ fontSize: 11.5, color: "var(--warning)", margin: "8px 0 0" }}>You'll need it to cancel or revoke. We won't show it again.</p>
          </div>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span className="badge b-neutral">created</span>
            <Button variant="danger" sm onClick={onRevoke}>Revoke link</Button>
          </div>
        </Card>
      )}
    </div>
  );
}
