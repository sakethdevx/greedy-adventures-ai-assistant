/** Pure URL helpers. No dataset import, so client components can use them safely. */

const FLAGS = "https://cdn.jsdelivr.net/npm/flag-icons@7.2.3/flags";
const ICONS = "https://cdn.jsdelivr.net/npm/@phosphor-icons/core@2.1.1/assets/regular";

/** Square flag (tiles, reels) or 4:3 flag (cards). */
export function flagUrl(countryCode: string, shape: "1x1" | "4x3" = "1x1"): string {
  return `${FLAGS}/${shape}/${countryCode.toLowerCase()}.svg`;
}

export function iconUrl(name: string): string {
  return `${ICONS}/${name}.svg`;
}
