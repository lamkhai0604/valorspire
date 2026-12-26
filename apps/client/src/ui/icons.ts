/**
 * PLACEHOLDER ART drawn in code: navy enamel with brass edges, after the
 * approved dock style. Replace with the painted icons when they arrive as separate files.
 */
const BRASS = "#e9b949";
const LIGHT = "#f6dc98";
const NAVY = "#22315c";
const DEEP = "#121a33";

const svg = (body: string, box = 48): string =>
  `<svg viewBox="0 0 ${box} ${box}" aria-hidden="true" focusable="false" stroke-linejoin="round" stroke-linecap="round">${body}</svg>`;

const star = (cx: number, cy: number, long: number, short: number, fill: string): string => {
  const points = Array.from({ length: 8 }, (_, i) => {
    const r = i % 2 === 0 ? long : short;
    const a = (i / 8) * Math.PI * 2 - Math.PI / 2;
    return `${(cx + Math.cos(a) * r).toFixed(1)},${(cy + Math.sin(a) * r).toFixed(1)}`;
  });
  return `<polygon points="${points.join(" ")}" fill="${fill}"/>`;
};

export const ICONS = {
  heroes: svg(
    `<g stroke="${BRASS}" stroke-width="2.5"><rect x="6" y="11" width="20" height="28" rx="3" fill="${DEEP}" transform="rotate(-12 16 25)"/><rect x="22" y="11" width="20" height="28" rx="3" fill="${DEEP}" transform="rotate(12 32 25)"/><rect x="13" y="8" width="22" height="32" rx="3" fill="${NAVY}"/></g><circle cx="24" cy="20" r="5.5" fill="${LIGHT}"/><path d="M15.5 36c.6-6 4-9 8.500-9s7.900 3 8.500 9z" fill="${LIGHT}"/>`,
  ),
  summon: svg(`<circle cx="24" cy="24" r="18" fill="${NAVY}" stroke="${BRASS}" stroke-width="2.5"/><circle cx="24" cy="24" r="13" fill="none" stroke="${LIGHT}" stroke-width="1.200" opacity=".7"/>${star(24, 24, 15, 4.5, LIGHT)}`),
  lock: svg(`<path d="M15 22v-6a9 9 0 0 1 18 0v6" fill="none" stroke="${LIGHT}" stroke-width="4"/><rect x="10" y="21" width="28" height="21" rx="4" fill="${BRASS}" stroke="${DEEP}" stroke-width="2"/><path d="M24 28v7" stroke="${DEEP}" stroke-width="4"/>`),
  compass: svg(
    `<circle cx="32" cy="9" r="5" fill="none" stroke="${BRASS}" stroke-width="3"/><circle cx="32" cy="36" r="23" fill="${NAVY}" stroke="${BRASS}" stroke-width="4.500"/><circle cx="32" cy="36" r="17" fill="none" stroke="${LIGHT}" stroke-width="1.200" opacity=".6"/><g transform="rotate(38 32 36)"><polygon points="32,17 37.500,36 32,55 26.500,36" fill="${LIGHT}"/><polygon points="32,17 37.500,36 26.500,36" fill="${BRASS}"/></g><circle cx="32" cy="36" r="3" fill="${DEEP}"/>`,
    64,
  ),
  gold: svg(`<circle cx="24" cy="24" r="18" fill="${BRASS}" stroke="#9a6a14" stroke-width="2.500"/><circle cx="24" cy="24" r="13" fill="none" stroke="#9a6a14" stroke-width="1.500"/>${star(24, 24, 10, 3.500, "#fff3cf")}`),
  recenter: svg(`<g fill="none" stroke="${LIGHT}" stroke-width="3.500"><circle cx="24" cy="24" r="11"/><path d="M24 5v9M24 34v9M5 24h9M34 24h9"/></g><circle cx="24" cy="24" r="3.500" fill="${LIGHT}"/>`),
  hide: svg(`<path d="M5 24c5-8 11.500-12 19-12s14 4 19 12c-5 8-11.500 12-19 12S10 32 5 24z" fill="none" stroke="${LIGHT}" stroke-width="3.500"/><circle cx="24" cy="24" r="5.500" fill="${LIGHT}"/><path d="M9 40L39 8" stroke="${LIGHT}" stroke-width="3.500"/>`),
} as const;

export function icon(name: keyof typeof ICONS): HTMLElement {
  const span = document.createElement("span");
  span.className = "icon";
  span.innerHTML = ICONS[name];
  return span;
}
