import { createContext, useContext, useState, type ReactNode } from "react";

/** In-memory record of links created THIS session. The management token is kept only in
 *  memory (never persisted) so the author can cancel/revoke without re-entering it. */
export interface SessionIntent {
  id: string;
  token: string;
  mgmt: string;
  amountMinor: number;
  currency: string;
  status: string;
}

interface SessionCtx {
  intents: SessionIntent[];
  add: (i: SessionIntent) => void;
  update: (id: string, status: string) => void;
}

const Ctx = createContext<SessionCtx | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [intents, setIntents] = useState<SessionIntent[]>([]);
  const add = (i: SessionIntent) => setIntents((p) => [i, ...p.filter((x) => x.id !== i.id)]);
  const update = (id: string, status: string) => setIntents((p) => p.map((x) => (x.id === id ? { ...x, status } : x)));
  return <Ctx.Provider value={{ intents, add, update }}>{children}</Ctx.Provider>;
}

export function useSession(): SessionCtx {
  const c = useContext(Ctx);
  if (!c) throw new Error("useSession must be used within a SessionProvider");
  return c;
}
