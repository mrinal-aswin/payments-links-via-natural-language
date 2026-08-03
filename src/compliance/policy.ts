/**
 * Compliance seams (M3). SCA/3DS is applied where the rail/region requires it. PAN never
 * touches this application: the collect is a request-to-pay, and a card build would use a
 * PSP's HOSTED FIELDS so the PAN stays out of this app's PCI scope entirely.
 */
export interface CompliancePolicy {
  scaRequired(rail: string, region: string): boolean;
}

const SCA_REGIONS = new Set(["EEA", "UK"]);

export const defaultCompliance: CompliancePolicy = {
  scaRequired: (_rail, region) => SCA_REGIONS.has(region),
};

/** PAN is never in this app's scope — hosted-fields tokenization keeps it out of PCI scope. */
export function panInScope(): boolean {
  return false;
}
