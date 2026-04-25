// Public-production gate for surfaces whose data source is still synthetic.
// When NEXT_PUBLIC_PROD_HIDE_SYNTHETIC === "1" these panels render a clear
// "Disabled in public production — awaiting real data source" banner instead
// of the synthetic dataset. This prevents operators from misreading demo
// values as real during controlled pilot / public production.
export const SYNTHETIC_PANELS_HIDDEN =
  typeof process !== "undefined" &&
  process.env.NEXT_PUBLIC_PROD_HIDE_SYNTHETIC === "1";

export function syntheticPanelNotice(label: string): string {
  return `${label} disabled in public production — awaiting real data source wiring.`;
}
