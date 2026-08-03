import { useEffect } from "react";
import { useApi, formatMinor } from "../lib/api";
import { useSession } from "../session";
import { StatusBadge, Card, Button, useToast } from "../ui";

export default function Dashboard() {
  const api = useApi();
  const session = useSession();
  const toast = useToast();
  const count = session.intents.length;

  useEffect(() => {
    let live = true;
    async function poll() {
      for (const it of session.intents) {
        try { const s = await api.status(it.id); if (live) session.update(it.id, s.status); } catch { /* ignore */ }
      }
    }
    poll();
    const t = setInterval(poll, 4000);
    return () => { live = false; clearInterval(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [count]);

  async function cancel(id: string, mgmt: string) {
    const ok = await api.cancel(id, mgmt);
    toast(ok ? "Canceled" : "Cannot cancel");
    if (ok) session.update(id, "canceled");
  }

  return (
    <div style={{ padding: "36px 0", maxWidth: 620 }} className="stack">
      <h1 style={{ fontSize: 32, fontWeight: 300, letterSpacing: "-0.64px" }}>This session</h1>
      {count === 0 && <Card className="center muted">No links yet — create one and it shows up here.</Card>}
      {session.intents.map((it) => (
        <Card key={it.id} style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <div style={{ flex: 1, minWidth: 160 }}>
            <div style={{ fontWeight: 400, fontSize: 16 }} className="tnum">{formatMinor(it.amountMinor, it.currency)}</div>
            <div className="mono muted" style={{ fontSize: 12 }}>{it.token.slice(0, 12)}…</div>
          </div>
          <StatusBadge status={it.status} />
          <Button variant="ghost" sm onClick={() => cancel(it.id, it.mgmt)}>Cancel</Button>
        </Card>
      ))}
    </div>
  );
}
