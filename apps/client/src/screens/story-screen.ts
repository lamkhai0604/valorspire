import { arenaFile } from "../battle/setup.ts";
import { cast, floorOf, linesOf, type Line, type SceneId } from "../story/scenes.ts";
import { el, press, setText } from "../ui/dom.ts";
import { STRINGS } from "../ui/strings.ts";
import { HEROES, type HeroId } from "../world/heroes.ts";
import type { Screen, Stage } from "./screen.ts";

/** Where the face is in each full-body cutout, as a share of its width, so every head stands at the same place. */
const FACE: Partial<Record<HeroId, number>> = { kaelen: 0.57, elyra: 0.5, corin: 0.58, mira: 0.67, rhea: 0.67 };

/** A short talk before or after a fight. It only shows words: nothing here changes the save or the battle. */
export class StoryScreen implements Screen {
  private readonly lines: readonly Line[];
  private readonly root = el("main", "story");
  private readonly figures = { left: el("img", "story-hero is-left"), right: el("img", "story-hero is-right") };
  private readonly speaker = el("h1", "story-name");
  private readonly words = el("p", "story-words");
  private readonly count = el("span", "story-count");
  private readonly forward: HTMLButtonElement;
  private readonly artUrl: (file: string) => string;
  private readonly done: () => void;
  private index = 0;
  private closed = false;

  /** `done` runs once, after the last line or a skip. */
  constructor(stage: Stage, id: SceneId, done: () => void) {
    this.lines = linesOf(id);
    this.artUrl = stage.artUrl;
    this.done = done;
    this.root.style.backgroundImage = `url("${stage.artUrl(arenaFile(floorOf(id)))}")`;
    // Fetched now, so nobody arrives after their line.
    for (const hero of new Set(this.lines.map((l) => l.hero))) new Image().src = this.cutout(hero);
    for (const figure of Object.values(this.figures)) {
      figure.alt = "";
      // A missing picture leaves the name and the words.
      figure.addEventListener("error", () => (figure.hidden = true));
    }

    this.forward = press("panel-main", STRINGS.next, () => this.advance());
    const skip = press("story-skip", STRINGS.skip, () => this.finish());
    const card = el("section", "story-card");
    const foot = el("div", "story-foot");
    foot.append(this.count, this.forward);
    this.words.setAttribute("aria-live", "polite");
    card.append(this.speaker, this.words, foot);
    this.root.append(this.figures.left, this.figures.right, card, skip);
    // Anywhere on the picture works too. The buttons answer for themselves.
    this.root.addEventListener("click", (event) => {
      if (!(event.target as Element).closest("button")) this.advance();
    });
    // A key held down is one press, not many.
    this.root.addEventListener("keydown", (event) => {
      if (event.repeat && (event.key === "Enter" || event.key === " ")) event.preventDefault();
    });
    stage.hudRoot.replaceChildren(this.root);
    this.say();
    this.forward.focus({ preventScroll: true });
  }

  private cutout(hero: HeroId): string {
    return this.artUrl(`${hero}-cutout.webp`);
  }

  private advance(): void {
    if (this.index + 1 >= this.lines.length) return this.finish();
    this.index++;
    this.say();
  }

  private say(): void {
    const { hero, text } = this.lines[this.index]!;
    const on = cast(this.lines, this.index);
    for (const side of ["left", "right"] as const) {
      const figure = this.figures[side];
      const who = on[side];
      if (who && figure.dataset.hero !== who) {
        figure.dataset.hero = who;
        figure.hidden = false;
        figure.src = this.cutout(who);
        figure.style.setProperty("--face", `${-100 * (FACE[who] ?? 0.5)}%`);
      }
      if (!who) figure.hidden = true;
      figure.classList.toggle("is-speaking", on.speaks === side);
    }
    setText(this.speaker, HEROES.find((h) => h.id === hero)!.name.split(" ")[0]!);
    setText(this.words, text);
    setText(this.count, `${this.index + 1} / ${this.lines.length}`);
    setText(this.forward, this.index + 1 < this.lines.length ? STRINGS.next : STRINGS.continue);
  }

  private finish(): void {
    if (this.closed) return;
    this.closed = true;
    this.done();
  }

  update(): void {}
  resize(): void {}
  destroy(): void {
    this.closed = true;
  }
}
