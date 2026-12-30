import { placeholderData } from "@valorspire/game-data";
import { TICKS_PER_SECOND } from "@valorspire/sim";
import type { UnitInfo } from "../battle/setup.ts";
import { bannerAt, type Cue, type Timeline } from "../battle/timeline.ts";
import { HEROES } from "../world/heroes.ts";
import { el, portrait, setText } from "./dom.ts";
import { HERO_PROFILES, ultimateName } from "./hero-card.ts";
import { paperArt } from "./paper-art.ts";
import { STRINGS, floorName } from "./strings.ts";

export type Speed = 1 | 2;

/** A replay can be sped up and skipped. A live battle can only be watched. */
export type BattleHudMode = { kind: "replay"; speed: Speed; setSpeed(speed: Speed): void; skip(): void } | { kind: "live"; label: string };

export interface BattleHudActions {
  leave(): void;
}

/** HTML layer over the battle: floor name, party health, speed controls and the result. */
export class BattleHud {
  private readonly root: HTMLElement;
  private readonly party = new Map<string, { card: HTMLElement; fill: HTMLElement; energy: HTMLElement; text: HTMLElement; maxHp: number }>();
  /** Survival floors: the wave and the time left to hold out. */
  private readonly survival: { line: HTMLElement; waves: number; seconds: number } | null;
  private readonly speeds = new Map<Speed, HTMLButtonElement>();
  private readonly controls = el("div", "battle-controls");
  private readonly live = el("span", "live-label");
  private readonly banner = el("div", "cut-in");
  private announced: Cue | null = null;
  private readonly artUrl: (file: string) => string;
  private readonly calm: boolean;

  constructor(root: HTMLElement, floor: number, units: readonly UnitInfo[], artUrl: (file: string) => string, mode: BattleHudMode, calm: boolean, actions: BattleHudActions) {
    this.root = root;
    this.artUrl = artUrl;
    this.calm = calm;
    const header = el("header", "masthead");
    header.append(el("h1", "masthead-title", STRINGS.floor(floor)), el("p", "masthead-place", floorName(floor)));
    const encounter = placeholderData.floors[floor - 1]?.encounter;
    this.survival = encounter?.mode === "survival" ? { line: el("p", "masthead-survival"), waves: encounter.waves.length, seconds: encounter.timeLimitTicks / TICKS_PER_SECOND } : null;
    if (this.survival) header.append(this.survival.line);

    const party = el("div", "party");
    party.setAttribute("role", "group");
    party.setAttribute("aria-label", STRINGS.party);
    for (const unit of units) {
      if (unit.look.type !== "hero") continue;
      const { hero } = unit.look;
      const art = HEROES.find((h) => h.id === hero)!;
      const card = el("div", unit.guest ? "party-hero is-guest" : "party-hero");
      const face = el("img", "party-face");
      face.src = artUrl(art.portrait);
      face.alt = "";
      const bar = el("span", "hp-bar");
      const fill = el("span", "hp-fill");
      bar.append(fill);
      const energyBar = el("span", "energy-bar");
      const energy = el("span", "energy-fill");
      energyBar.append(energy);
      const text = el("span", "party-status");
      const label = el("span", "party-label");
      label.append(el("span", "party-name", unit.guest ? `${art.name.split(" ")[0]!} · ${STRINGS.guest}` : art.name.split(" ")[0]!), bar, energyBar, text);
      card.append(portrait(face, unit.level), label);
      party.append(card);
      this.party.set(unit.uid, { card, fill, energy, text, maxHp: unit.maxHp });
    }

    if (mode.kind === "replay") {
      this.controls.append(this.speedButtons(mode), this.button("control", STRINGS.skip, () => mode.skip()));
      this.showSpeed(mode.speed);
    } else {
      this.live.textContent = mode.label;
      this.controls.append(this.live);
    }
    this.controls.append(this.button("control", STRINGS.leave, () => actions.leave()));
    this.banner.hidden = true;
    this.banner.setAttribute("aria-hidden", "true");
    // Fetched now, so the first banner does not appear without its picture.
    for (const unit of units) if (unit.look.type === "hero") paperArt(artUrl(HERO_PROFILES[unit.look.hero].art)).catch(() => undefined);
    root.replaceChildren(header, this.banner, party, this.controls);
  }

  private speedButtons(mode: Extract<BattleHudMode, { kind: "replay" }>): HTMLElement {
    const speeds = el("div", "speed");
    speeds.setAttribute("role", "group");
    speeds.setAttribute("aria-label", STRINGS.speed);
    for (const value of [1, 2] as const) {
      const button = this.button("control", `${value}×`, () => {
        mode.setSpeed(value);
        this.showSpeed(value);
      });
      this.speeds.set(value, button);
      speeds.append(button);
    }
    return speeds;
  }

  private button(className: string, text: string, press: () => void): HTMLButtonElement {
    const button = el("button", className, text);
    button.type = "button";
    button.addEventListener("click", press);
    return button;
  }

  private showSpeed(speed: Speed): void {
    for (const [value, button] of this.speeds) button.setAttribute("aria-pressed", String(value === speed));
  }

  update(timeline: Timeline, t: number): void {
    this.announce(timeline, t);
    if (this.survival) {
      const wave = timeline.waves.filter((at) => at <= t).length;
      setText(this.survival.line, `${STRINGS.wave(Math.max(1, wave), this.survival.waves)} · ${STRINGS.holdOut(Math.max(0, this.survival.seconds - t))}`);
    }
    for (const [uid, { card, fill, energy, text, maxHp }] of this.party) {
      // The guest's card appears when the guest does.
      card.hidden = t < timeline.arrivalOf(uid);
      const hp = timeline.hpAt(uid, t);
      const charge = hp > 0 ? timeline.energyAt(uid, t) : 0;
      energy.style.width = `${charge}%`;
      card.classList.toggle("is-charged", charge >= 100);
      const shown = `${hp} / ${maxHp}`;
      if (text.textContent === shown) continue;
      text.textContent = shown;
      fill.style.width = `${(hp / maxHp) * 100}%`;
      card.classList.toggle("is-down", hp <= 0);
    }
  }

  /** The banner that names an ultimate slides in just before it lands. */
  private announce(timeline: Timeline, t: number): void {
    // An ultimate can end the fight; the clock then stops, and its banner must not stay.
    const now = t < timeline.duration ? bannerAt(timeline, t) : null;
    this.banner.hidden = now === null;
    if (!now) return;
    const { cue, k } = now;
    if (cue !== this.announced) {
      this.announced = cue;
      const profile = HERO_PROFILES[cue.hero!];
      const face = el("div", "cut-in-art");
      // Without its picture the banner still names the skill.
      paperArt(this.artUrl(profile.art)).then((canvas) => cue === this.announced && face.replaceChildren(canvas), () => undefined);
      const words = el("div", "cut-in-words");
      words.append(el("b", "", ultimateName(cue.skill!)), el("span", "", `${HEROES.find((h) => h.id === cue.hero)!.name} · ${profile.title}`));
      this.banner.style.setProperty("--tint", profile.tint);
      this.banner.replaceChildren(face, words);
    }
    const arrive = 1 - Math.min(1, k / 0.18);
    const leave = Math.max(0, (k - 0.82) / 0.18);
    this.banner.style.opacity = String(1 - leave);
    this.banner.style.transform = this.calm ? "none" : `translateX(${-100 * arrive ** 2 + 4 * leave}%)`;
  }

  setLive(text: string): void {
    setText(this.live, text);
  }

  /** Shows a hero's new level on its card, with a short flash. */
  levelUp(uid: string, level: number): void {
    const card = this.party.get(uid)?.card;
    const badge = card?.querySelector<HTMLElement>(".portrait-level");
    if (!card || !badge) return;
    badge.textContent = STRINGS.level(level);
    card.classList.add("is-levelled");
  }

  showResult(panel: HTMLElement): void {
    this.controls.hidden = true;
    this.root.append(panel);
    panel.querySelector<HTMLElement>(".panel-main")?.focus({ preventScroll: true });
  }
}
