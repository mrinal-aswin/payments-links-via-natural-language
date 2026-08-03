import type { Rail } from "./types";
import {
  ALIAS_PATTERN,
  ALIAS_MIN_LEN,
  ALIAS_MAX_LEN,
  FORBIDDEN_ALIAS_CODEPOINTS,
} from "./constants";

/**
 * A rail registry maps `rail -> { validator, normalizer, supported currencies }`.
 * Adding a rail or currency is a DATA change, never an if/elif edit. The alias
 * validator is a PERMISSIVE opaque-handle check — never a rail-address regex.
 */
export interface RailSpec {
  rail: Rail;
  supportedCurrencies: ReadonlySet<string>;
  validateAlias(alias: string): boolean;
  normalizeAlias(alias: string): string;
}

function permissiveAlias(alias: string): boolean {
  if (alias.length < ALIAS_MIN_LEN || alias.length > ALIAS_MAX_LEN) return false;
  if (FORBIDDEN_ALIAS_CODEPOINTS.test(alias)) return false;
  if ((alias.match(/@/g)?.length ?? 0) > 1) return false;
  return ALIAS_PATTERN.test(alias);
}

export const RAIL_REGISTRY: Record<Rail, RailSpec> = {
  GENERIC_AED: {
    rail: "GENERIC_AED",
    supportedCurrencies: new Set(["AED"]),
    validateAlias: permissiveAlias,
    normalizeAlias: (a) => a.normalize("NFC").toLowerCase(),
  },
};

export function railSpec(rail: Rail): RailSpec {
  const spec = RAIL_REGISTRY[rail];
  if (!spec) throw new Error(`unknown rail: ${rail}`);
  return spec;
}
