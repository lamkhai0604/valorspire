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
  equip: svg(`<path d="M24 6l15 5v11c0 10-6.500 16-15 20-8.500-4-15-10-15-20V11z" fill="${NAVY}" stroke="${BRASS}" stroke-width="2.500"/><path d="M24 11l10.500 3.500V22c0 7-4.500 11.500-10.500 14.500z" fill="${LIGHT}" opacity=".16"/><g stroke="${DEEP}" stroke-width="1.500"><path d="M37 5l5-1-1 5-20 21-4-4z" fill="${LIGHT}"/><path d="M12 24l11 11-3 3-11-11z" fill="${BRASS}"/><path d="M12.500 31.500l3 3-6 6-3-3z" fill="${BRASS}"/></g>`),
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

/** Line icons for skills, until the painted set is approved. */
const SKILL_ICONS = {
  sword: '<path d="M5 19 19 5M19 5h-4M19 5v4M5 14l5 5M4 20l2-2"/>',
  shield: '<path d="M12 3l8 3v5c0 5-3.500 8-8 10-4.500-2-8-5-8-10V6z"/>',
  burst: '<path d="M12 3v5M12 16v5M3 12h5M16 12h5M6 6l3 3M15 15l3 3M18 6l-3 3M9 15l-3 3"/>',
  heart: '<path d="M12 20S4 15 4 9a4 4 0 0 1 8-1 4 4 0 0 1 8 1c0 6-8 11-8 11z"/>',
  bow: '<path d="M8 3c8 2 13 7 13 13"/><path d="M8 3l13 13" stroke-width="1.2"/><path d="M3 21 17 7M3 21v-4M3 21h4"/>',
  book: '<path d="M4 5c3-1 6-1 8 1 2-2 5-2 8-1v14c-3-1-6-1-8 1-2-2-5-2-8-1zM12 6v14"/>',
  bell: '<path d="M6 17V11a6 6 0 0 1 12 0v6l2 2H4zM10 21h4M12 3v2"/>',
  shout: '<path d="M4 10v4h4l6 5V5L8 10zM17 9c1.500 2 1.500 4 0 6M20 6c3 4 3 8 0 12"/>',
  oath: '<path d="M12 5l5 2v4c0 4-2 6-5 8-3-2-5-4-5-8V7z"/><path d="M12 1v1M2.500 9H4M20 9h1.500M4.500 3.500l1 1M19.500 3.500l-1 1M12 9v6M9.500 11h5"/>',
  guard: '<path d="M4 19c0-9 3-14 8-14s8 5 8 14z"/><path d="M9 14h6M12 11v6"/>',
  aim: '<circle cx="12" cy="12" r="7"/><path d="M12 2v6M12 16v6M2 12h6M16 12h6"/>',
  vine: '<path d="M12 3v11M9 11l3 4 3-4"/><path d="M4 20c2-5 5-1 8-1s6-4 8 1M6 15c0-2 2-3 3-3M18 15c0-2-2-3-3-3"/>',
  compass: '<circle cx="12" cy="12" r="9"/><path d="M15.500 8.500 13.500 13.500 8.500 15.500 10.500 10.500z"/>',
  finish: '<path d="M5 19 16 8M13 5l6 6M16 8l4-4M4 15l5 5"/><path d="M4 5l2 2M8 3v2M3 9h2"/>',
  echo: '<path d="M8 15v-4a4 4 0 0 1 8 0v4l1.500 1.500h-11zM11 19h2"/><path d="M4 7c-1.500 3-1.500 7 0 10M20 7c1.500 3 1.500 7 0 10"/>',
  quill: '<path d="M20 3C11 4 7 9 6 17l-2 4M6 17c7 0 11-4 14-14M10 13l5-5"/>',
  seal: '<circle cx="12" cy="10" r="6.500"/><path d="M9 16l-2 6 5-3 5 3-2-6M9.500 10l2 2 3-4"/>',
  hammer: '<path d="M12 6l6 6 3-3-6-6zM14 9 4 19l2 2 10-10"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 3M12 3v1.500M12 19.500V21M3 12h1.500M19.500 12H21"/>',
  dagger: '<path d="M20 3c-7 1-11 5-13 10l4 4c5-2 9-6 9-14zM6 12l6 6M8.500 15.500 4 20"/>',
  moth: '<path d="M12 8v9M12 10C9 4 4 4 3 5c0 5 3 8 9 7M12 10c3-6 8-6 9-5 0 5-3 8-9 7M12 13c-4 0-6 3-5 7 3 0 5-3 5-6M12 13c4 0 6 3 5 7-3 0-5-3-5-6"/>',
  frost: '<path d="M12 2v20M3.500 7l17 10M20.500 7l-17 10M9 3.500l3 3 3-3M9 20.500l3-3 3 3"/>',
  prism: '<path d="M12 2l6 6v8l-6 6-6-6V8zM6 8h12M12 2v20"/>',
  talent: '<path d="M12 3l2.600 5.600 6 .7-4.500 4.100 1.200 6L12 16.400 6.700 19.400l1.200-6L3.400 9.300l6-.7z"/>',
} as const;
export type SkillIcon = keyof typeof SKILL_ICONS;

export function skillIcon(name: SkillIcon): HTMLElement {
  const span = document.createElement("span");
  span.className = "skill-icon";
  span.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">${SKILL_ICONS[name]}</svg>`;
  return span;
}
