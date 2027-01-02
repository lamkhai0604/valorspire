import { placeholderData } from "@valorspire/game-data";
import { FORMATION_IDS, formationRanks, type FormationId } from "@valorspire/sim";
import type { Save } from "../battle/save.ts";
import { MONSTERS, MONSTER_FOR_TEMPLATE } from "../battle/monsters.ts";
import { HERO_FOR_TEMPLATE, arenaFile } from "../battle/setup.ts";
import { el, picture, press, setText } from "../ui/dom.ts";
import { formationCells } from "../ui/formation-grid.ts";
import { firstName, heroArt } from "../ui/gains.ts";
import { HERO_CLASS_TEXT, STRINGS } from "../ui/strings.ts";
import { CELL } from "../world/heroes.ts";
import type { Screen, Stage } from "./screen.ts";

/** Skills whose target depends on the formation. */
type Threat = "pounce" | "volley";
const threatOf = (templateId: string): Threat | null => {
  const skill = placeholderData.enemies[templateId]!.skill;
  return skill?.target === "flank" ? "pounce" : skill?.effect === "rankDamage" ? "volley" : null;
};
/** The slots a threat falls on. */
const threatened = (threat: Threat, shape: FormationId): readonly number[] => {
  const ranks = formationRanks(shape);
  return threat === "pounce" ? ranks[0]!.slice(-1) : ranks.at(-1)!;
};

/** Heroes made to take hits. Anyone else in the front rank gets a warning, never a ban. */
const STURDY = new Set(["tank", "warrior"]);

/**
 * Choose a formation and who stands where. Nothing is kept until the player
 * confirms, and it never changes a hero on its own.
 */
export class FormationScreen implements Screen {
  private readonly save: Save;
  private readonly artUrl: (file: string) => string;
  private readonly root = el("main", "formation");
  private readonly shapes = el("div", "shapes");
  private readonly board = el("div", "board");
  private readonly bench = el("div", "bench");
  private readonly say = el("p", "formation-say");
  private readonly listeners = new AbortController();
  /** Squad by slot, then the reserve. Changing places swaps two entries. */
  private readonly order: string[];
  /** What the enemies on this floor do to certain places. */
  private readonly threats: ReadonlySet<Threat>;
  private readonly confirm: HTMLButtonElement;
  /** Only a fight needs everyone on their feet; the squad itself can be edited at any time. */
  private readonly fights: boolean;
  private sinceTick = 1;
  private shape: FormationId;
  private chosen: number | null = null;

  constructor(stage: Stage, save: Save, floor: number | null, actions: { leave(): void; fight(): void }) {
    this.save = save;
    this.artUrl = stage.artUrl;
    this.fights = floor !== null;
    this.order = [...save.lineup, ...save.reserve.filter((id) => id in HERO_FOR_TEMPLATE)];
    this.shape = save.formation;
    this.threats = new Set(floor === null ? [] : placeholderData.floors[floor - 1]!.encounter.waves.flatMap((w) => w.enemies.flatMap((e) => threatOf(e.templateId) ?? [])));

    this.root.style.backgroundImage = `url("${stage.artUrl(arenaFile(floor ?? 1))}")`;
    const header = el("header", "formation-title");
    header.append(el("h1", "masthead-title", STRINGS.formation), el("p", "masthead-place", floor === null ? STRINGS.mainSquad : STRINGS.floor(floor)));
    this.shapes.setAttribute("role", "group");
    this.shapes.setAttribute("aria-label", STRINGS.shape);
    const top = el("div", "formation-top");
    top.append(header, this.shapes);

    const middle = el("div", "formation-middle");
    middle.append(this.board);
    if (floor !== null) middle.append(this.enemyField(floor), this.enemyCard(floor));

    this.say.setAttribute("aria-live", "polite");
    this.confirm = press("panel-main", floor === null ? STRINGS.save : STRINGS.fight, () => {
      if (!save.setLineup(this.order.slice(0, save.lineup.length), this.shape)) return;
      if (floor === null) actions.leave();
      else actions.fight();
    });
    const buttons = el("div", "panel-buttons");
    buttons.append(press("panel-close", STRINGS.back, () => actions.leave()), this.confirm);
    const bar = el("footer", "formation-bar");
    bar.append(this.bench, this.say, buttons);

    this.root.append(top, middle, bar);
    stage.hudRoot.append(this.root);
    stage.app.canvas.style.cursor = "default";
    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape") return;
      if (this.chosen === null) actions.leave();
      else {
        this.chosen = null;
        this.draw();
      }
    }, { signal: this.listeners.signal });
    this.draw();
    setText(this.say, STRINGS.chooseFirst);
  }

  /** The first wave, standing to the right of the board. Enemies without art yet are only named on the card. */
  private enemyField(floor: number): HTMLElement {
    const field = el("div", "foes");
    field.setAttribute("aria-hidden", "true");
    for (const e of [...placeholderData.floors[floor - 1]!.encounter.waves[0]!.enemies].sort((a, b) => a.slot - b.slot)) {
      const monster = MONSTER_FOR_TEMPLATE[e.templateId];
      if (!monster) continue;
      const { file, sheet, frames, scale } = MONSTERS[monster];
      const frame = frames.stand;
      const foe = el("div", "foe");
      const body = el("span", "foe-figure");
      body.style.width = `calc(var(--cell) * ${((frame.width * scale) / 134).toFixed(3)})`;
      body.style.aspectRatio = `${frame.width} / ${frame.height}`;
      body.style.backgroundImage = `url("${this.artUrl(file)}")`;
      body.style.backgroundSize = `${(sheet.width / frame.width) * 100}% ${(sheet.height / frame.height) * 100}%`;
      body.style.backgroundPosition = `${(frame.x / (sheet.width - frame.width)) * 100}% ${(frame.y / (sheet.height - frame.height)) * 100}%`;
      foe.append(body, el("span", "foe-label", STRINGS.level(e.level)));
      field.append(foe);
    }
    return field;
  }

  private enemyCard(floor: number): HTMLElement {
    const card = el("section", "enemy-card");
    const list = el("ul", "enemy-list");
    const groups = new Map<string, { name: string; line: string; note: string; count: number }>();
    for (const e of placeholderData.floors[floor - 1]!.encounter.waves.flatMap((w) => w.enemies)) {
      const template = placeholderData.enemies[e.templateId]!;
      const key = `${e.templateId}/${e.level}`;
      const threat = threatOf(e.templateId);
      const group = groups.get(key) ?? { name: template.name, line: STRINGS.enemyLine(e.level, template.stats.range === 1), note: threat ? STRINGS.threats[threat].note : "", count: 0 };
      group.count += 1;
      groups.set(key, group);
    }
    for (const { name, line, note, count } of groups.values()) {
      const row = el("li", "enemy-row");
      row.append(el("span", "enemy-name", `${count} × ${name}`), el("span", "enemy-line", line));
      if (note) row.append(el("span", "enemy-note", note));
      list.append(row);
    }
    card.append(el("h2", "panel-title", STRINGS.enemies), list);
    return card;
  }

  private pick(index: number): void {
    if (this.chosen === null) {
      this.chosen = index;
      setText(this.say, STRINGS.chooseSecond(firstName(this.order[index]!)));
    } else {
      const from = this.chosen;
      this.chosen = null;
      [this.order[from], this.order[index]] = [this.order[index]!, this.order[from]!];
      this.report();
    }
    this.draw();
  }

  /** Says who will take the first hits. */
  private report(): void {
    const exposed = formationRanks(this.shape)[0]!.map((slot) => this.order[slot]!).filter((id) => !STURDY.has(placeholderData.heroes[id]!.role));
    setText(this.say, exposed.length > 0 ? STRINGS.exposed(exposed.map(firstName)) : STRINGS.sturdyFront);
  }

  /** The hero as it stands on the field: the fourth picture of the idle sheet faces the enemy. */
  private figure(id: string): HTMLElement {
    const figure = el("span", "board-figure");
    figure.style.backgroundImage = `url("${this.artUrl(heroArt(id).sheet)}")`;
    figure.style.backgroundSize = `${(2048 / CELL) * 100}% ${(1024 / CELL) * 100}%`;
    return figure;
  }

  private draw(): void {
    const focused = document.activeElement?.getAttribute("data-key");
    const cells = formationCells(this.shape);
    const state = (index: number) => (index === this.chosen ? " is-chosen" : this.chosen !== null ? " is-target" : "");
    const heroButton = (index: number, className: string, content: Node[], place: string): HTMLButtonElement => {
      const id = this.order[index]!;
      const button = press(`${className}${state(index)}`, content, () => this.pick(index));
      button.dataset.key = `hero-${index}`;
      button.setAttribute("aria-pressed", String(index === this.chosen));
      button.setAttribute("aria-label", STRINGS.heroPlace(firstName(id), place, this.save.hero(id).level));
      return button;
    };

    this.shapes.replaceChildren(
      ...FORMATION_IDS.map((id) => {
        const own = formationCells(id);
        const mini = el("span", "shape-mini");
        for (let i = 0; i < 9; i++) mini.append(el("i", own.some((c) => c.row * 3 + c.column === i) ? "is-on" : ""));
        const button = press("shape", [mini, el("span", "", id)], () => {
          this.shape = id;
          this.chosen = null;
          this.report();
          this.draw();
        });
        button.dataset.key = `shape-${id}`;
        button.setAttribute("aria-pressed", String(id === this.shape));
        return button;
      }),
    );

    const names = [...STRINGS.ranks].reverse();
    this.sinceTick = 1;
    this.board.replaceChildren(...names.map((name, column) => el("span", column === 2 ? "board-rank is-front" : "board-rank", name)));
    for (let i = 0; i < 9; i++) {
      const slot = cells.findIndex((c) => c.row * 3 + c.column === i);
      if (slot < 0) {
        this.board.append(el("span", "board-cell"));
        continue;
      }
      const id = this.order[slot]!;
      const label = el("span", "board-label", `${firstName(id)} · ${STRINGS.level(this.save.hero(id).level)}`);
      if (this.save.restLeft(id) > 0) label.append(this.clockFor(id));
      const place = names[cells[slot]!.column]!;
      const threat = [...this.threats].find((x) => threatened(x, this.shape).includes(slot));
      if (threat) this.board.append(heroButton(slot, "board-cell is-open", [this.figure(id), el("span", "board-threat", STRINGS.threats[threat].here), label], `${place}, ${STRINGS.threats[threat].here}`));
      else this.board.append(heroButton(slot, "board-cell is-open", [this.figure(id), label], place));
    }

    const size = this.save.lineup.length;
    const cards = this.order.slice(size).map((id, i) => {
      const { level, stars } = this.save.hero(id);
      const text = el("span", "bench-text");
      text.append(el("b", "", firstName(id)), el("small", "", `${HERO_CLASS_TEXT[HERO_FOR_TEMPLATE[id]!]} · ${STRINGS.level(level)} · ${"★".repeat(stars)}`));
      if (this.save.restLeft(id) > 0) text.append(this.clockFor(id));
      return heroButton(size + i, "bench-hero", [picture("gain-face", this.artUrl(heroArt(id).portrait)), text], STRINGS.reserveHeroes);
    });
    this.bench.replaceChildren(el("span", "bench-title", STRINGS.reserveHeroes), ...(cards.length > 0 ? cards : [el("span", "bench-empty", STRINGS.reserveEmpty)]));
    if (focused) this.root.querySelector<HTMLElement>(`[data-key="${focused}"]`)?.focus();
  }

  private clockFor(id: string): HTMLElement {
    const clock = el("span", "rest-clock");
    clock.dataset.rest = id;
    return clock;
  }

  /** Once a second: how long the wounded still rest, and whether the squad can fight. */
  update(seconds: number): void {
    this.sinceTick += seconds;
    if (this.sinceTick < 1) return;
    this.sinceTick = 0;
    for (const clock of this.root.querySelectorAll<HTMLElement>("[data-rest]")) {
      const left = this.save.restLeft(clock.dataset.rest!);
      if (left === 0) clock.remove();
      else setText(clock, STRINGS.duration(left));
    }
    const hurt = this.fights ? this.order.slice(0, this.save.lineup.length).filter((id) => this.save.restLeft(id) > 0) : [];
    this.confirm.disabled = hurt.length > 0;
    if (hurt.length > 0 && this.chosen === null) setText(this.say, STRINGS.squadResting(hurt.map(firstName)));
  }

  resize(): void {}

  destroy(): void {
    this.listeners.abort();
    this.root.remove();
  }
}
