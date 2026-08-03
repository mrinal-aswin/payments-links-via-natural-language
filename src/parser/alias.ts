import { FORBIDDEN_ALIAS_CODEPOINTS, ALIAS_MIN_LEN } from "../domain/constants";
import { railSpec } from "../domain/rail-registry";

/**
 * Alias extraction with Unicode discipline (ADR-0006). The alias is an OPAQUE handle
 * string. Anchors, in priority order: (1) keyword `id/vpa/alias/handle/account/acct`,
 * (2) a bare `x@y` handle, (3) `to <handle>`. Two distinct aliases -> refuse. A
 * mixed-script alias does not auto-accept -> `alias_unverified` (force-confirm).
 */
export interface AliasResult {
  alias?: string;
  span?: [number, number];
  flags: string[];
  refuse?: "payee_alias_missing" | "payee_alias_ambiguous" | "payee_alias_invalid";
}

const KEYWORD_ANCHORED = /\b(?:id|vpa|alias|handle|account|acct)\b\s+(?:is\s+|=\s*|:\s*)?(@?[A-Za-z0-9][^\s,]*)/gi;
const AT_HANDLE = /(?:^|\s)(@?[A-Za-z0-9][A-Za-z0-9._+-]*@[A-Za-z0-9._+-]+)/g;
const TO_HANDLE = /\bto\s+(@?[A-Za-z0-9][A-Za-z0-9._+@-]+)/gi;

function clean(token: string): string {
  return token.replace(/^@/, "").replace(/[.,;:]+$/, "");
}

function isMixedScript(s: string): boolean {
  return /[A-Za-z]/.test(s) && /[^\x00-\x7F]/.test(s);
}

export function detectAlias(raw: string): AliasResult {
  const flags: string[] = [];
  const candidates = new Map<string, [number, number]>();

  const collect = (re: RegExp) => {
    let m: RegExpExecArray | null;
    while ((m = re.exec(raw)) !== null) {
      const g = m[1];
      if (!g) continue;
      const c = clean(g);
      if (c.length >= ALIAS_MIN_LEN) {
        const start = m.index + m[0].indexOf(g);
        if (!candidates.has(c)) candidates.set(c, [start, start + g.length]);
      }
    }
  };
  collect(new RegExp(KEYWORD_ANCHORED));
  collect(new RegExp(AT_HANDLE));
  collect(new RegExp(TO_HANDLE));

  const aliases = [...candidates.keys()];
  if (aliases.length === 0) return { flags, refuse: "payee_alias_missing" };
  if (aliases.length > 1) return { flags, refuse: "payee_alias_ambiguous" };

  const alias = aliases[0];
  if (FORBIDDEN_ALIAS_CODEPOINTS.test(alias)) return { flags, refuse: "payee_alias_invalid" };
  if (!railSpec("GENERIC_AED").validateAlias(alias)) return { flags, refuse: "payee_alias_invalid" };
  if (isMixedScript(alias)) flags.push("alias_unverified");

  const span = candidates.get(alias);
  return span ? { alias, span, flags } : { alias, flags };
}
