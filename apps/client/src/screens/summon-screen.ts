import { EPIC_GUARANTEE, heroesOf, placeholderData, summonRates, type SummonSize, type SummonedHero } from "@valorspire/game-data";
import type { Save } from "../battle/save.ts";
import { HERO_FOR_TEMPLATE } from "../battle/setup.ts";
import { SummonShow, type SummonArt } from "../scene/summon-show.ts";
import { el, picture, press, setText } from "../ui/dom.ts";
import { firstName, heroArt, rarityBadge } from "../ui/gains.ts";
import { Sound } from "../ui/sound.ts";
import { HERO_ANSWER, HERO_CLASS_TEXT, STRINGS } from "../ui/strings.ts";
import type { Screen, Stage } from "./screen.ts";

/** True only on the local dev server (`npm run dev`), never in a production build. */
export const SHOW_TEST_SHARDS = import.meta.env.DEV;

const POOL = placeholderData.heroes;
/** Everyone the circle can call. */
const NAMES = Object.keys(POOL).filter((id) => id in HERO_FOR_TEMPLATE).sort();
const sound = new Sound();

export interface SummonActions {
  leave(): void;
  heroes(templateId: string): void;
}

async function loadArt(artUrl: (file: string) => string): Promise<SummonArt> {
  const load = async (file: string) => {
    const image = new Image();
    image.src = artUrl(file);
    await image.decode();
    return image;
  };
  const all = async (file: (id: string) => string) => Object.fromEntries(await Promise.all(NAMES.map(async (id) => [id, await load(file(id))] as const)));
  const [scene, figures, faces] = await Promise.all([load("summon-night.webp"), all((id) => `${HERO_FOR_TEMPLATE[id]}-cutout.webp`), all((id) => heroArt(id).portrait)]);
  return { scene, figures, faces };
}

const shardIcon = () => el("span", "shard");

/** The summoning circle at night: the Book of Names, one call or ten, the mirrors, and who answered. */
export class SummonScreen implements Screen {
  private readonly stage: Stage;
  private readonly save: Save;
  private readonly actions: SummonActions;
  private readonly root = el("main", "summon");
  private readonly canvas = el("canvas", "summon-scene");
  private readonly lobby = el("div", "summon-lobby");
  private readonly shards = el("span", "");
  private readonly known = el("p", "");
  private readonly names = el("ol", "");
  private readonly wishes = el("div", "summon-wishes");
  private readonly odds = el("span", "");
  private readonly calls: Record<SummonSize, HTMLButtonElement>;
  private readonly skip: HTMLButtonElement;
  private readonly result = el("section", "summon-result");
  private readonly rates = el("dialog", "summon-rates");
  private readonly listeners = new AbortController();
  private show: SummonShow | null = null;
  private closed = false;

  constructor(stage: Stage, save: Save, actions: SummonActions) {
    this.stage = stage;
    this.save = save;
    this.actions = actions;
    this.calls = { 1: press("summon-call", "", () => this.call(1)), 10: press("summon-call is-main", "", () => this.call(10)) };
    this.skip = press("panel-close summon-skip", STRINGS.skip, () => this.show?.skip());
    this.skip.hidden = true;
    this.result.hidden = true;
    this.result.setAttribute("aria-live", "polite");
    this.buildLobby();
    this.buildRates();
    this.root.append(this.canvas, this.lobby, this.skip, this.result, this.rates);
    stage.hudRoot.append(this.root);
    this.draw();

    window.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || this.rates.open) return;
      if (!this.skip.hidden) this.show?.skip();
      else if (!this.result.hidden) this.toLobby();
      else actions.leave();
    }, { signal: this.listeners.signal });

    void this.open();
  }

  private async open(): Promise<void> {
    try {
      const art = await loadArt(this.stage.artUrl);
      if (this.closed) return;
      this.show = new SummonShow(this.canvas, art, sound, this.stage.calm);
      this.resize();
    } catch {
      // Calls still work without the show; the result comes at once.
    }
    this.draw();
  }

  // Lobby

  private buildLobby(): void {
    const head = el("header", "summon-head");
    head.append(el("h1", "", STRINGS.summon), el("p", "", STRINGS.summonLead));

    const top = el("div", "summon-top");
    const purse = el("div", "summon-chip");
    purse.append(shardIcon(), this.shards);
    const mute = press("summon-chip", STRINGS.sound(sound.on), () => {
      sound.on = !sound.on;
      mute.textContent = STRINGS.sound(sound.on);
      mute.setAttribute("aria-pressed", String(sound.on));
    });
    mute.setAttribute("aria-pressed", String(sound.on));
    top.append(purse, mute, press("summon-chip", STRINGS.back, () => this.actions.leave()));

    const book = el("section", "summon-paper summon-book");
    book.append(el("h2", "", STRINGS.bookOfNames), this.known, this.names);

    const epics = heroesOf(POOL, "epic");
    const wish = el("section", "summon-paper summon-wish");
    wish.append(el("h2", "", STRINGS.wishedName), el("p", "", epics.length > 1 ? STRINGS.wishNote : STRINGS.onlyEpic(epics.map(firstName).join())), this.wishes);
    for (const id of epics) {
      const button = press("", [picture("", this.stage.artUrl(heroArt(id).portrait)), el("span", "", firstName(id))], () => {
        this.save.setWish(id);
        this.draw();
      });
      button.dataset.hero = id;
      this.wishes.append(button);
    }

    const bar = el("div", "summon-calls");
    const line = el("p", "");
    line.append(this.odds, press("summon-link", STRINGS.rates, () => this.rates.showModal()));
    const row = el("div", "summon-row");
    row.append(this.calls[1], this.calls[10]);
    bar.append(line, row);

    this.lobby.append(head, top, book, wish, bar);
    // The free shards button is for local testing only and never ships in a build.
    if (SHOW_TEST_SHARDS) {
      this.lobby.append(
        press("summon-test", STRINGS.testShards, () => {
          this.save.addTestShards(10);
          this.draw();
        }),
      );
    }
  }

  private buildRates(): void {
    const table = el("table", "");
    const rates = summonRates(POOL);
    for (const tier of ["epic", "rare", "common"] as const) {
      if (rates[tier] === 0) continue;
      const row = table.insertRow();
      row.insertCell().append(rarityBadge(tier), ` ${heroesOf(POOL, tier).map(firstName).join(", ")}`);
      row.insertCell().textContent = STRINGS.percent(rates[tier]);
    }
    this.rates.append(el("h2", "", STRINGS.ratesTitle), table, ...STRINGS.ratesNotes(EPIC_GUARANTEE).map((text) => el("p", "", text)), press("panel-main", STRINGS.close, () => this.rates.close()));
  }

  private paintCall(button: HTMLButtonElement, count: SummonSize, label: string): void {
    const cost = this.save.summonCost(count);
    const price = el("small", "");
    if (cost > 0) price.append(shardIcon(), String(cost));
    else price.textContent = STRINGS.free;
    button.replaceChildren(label, price);
    button.disabled = this.save.shards < cost;
  }

  private draw(): void {
    const { save } = this;
    setText(this.shards, STRINGS.shards(save.shards));
    const epics = heroesOf(POOL, "epic");
    setText(this.odds, save.shards < 1 && save.summonCost(10) > 0 ? STRINGS.needShards : epics.length > 0 ? STRINGS.epicWithin(save.epicWithin) : "");
    for (const count of [1, 10] as const) {
      this.paintCall(this.calls[count], count, STRINGS.call(count));
    }
    setText(this.known, STRINGS.namesKnown(NAMES.filter((id) => save.owns(id)).length, NAMES.length));
    this.names.replaceChildren(
      ...NAMES.map((id, i) => {
        const row = el("li", "");
        if (save.owns(id)) row.append(el("span", "", heroArt(id).name), el("small", "", STRINGS.soulCount(save.hero(id).souls)));
        else {
          const smear = el("span", "summon-smear");
          smear.style.width = `${120 + ((i * 37) % 70)}px`;
          smear.setAttribute("role", "img");
          smear.setAttribute("aria-label", STRINGS.erasedName);
          row.append(smear);
        }
        return row;
      }),
    );
    for (const button of this.wishes.children) button.setAttribute("aria-pressed", String((button as HTMLElement).dataset.hero === (save.wish ?? (epics.length === 1 ? epics[0] : null))));
  }

  // Calling

  private call(count: SummonSize): void {
    // A batch under way pays first, so its experience and the new heroes do not cross.
    this.save.tickAuto(Date.now());
    const outcome = this.save.summon(count, crypto.getRandomValues(new Uint32Array(1))[0]!);
    if (!outcome) return;
    const { results, welcomeGift } = outcome;
    sound.wake();
    this.result.hidden = true;
    this.lobby.classList.add("is-away");
    this.lobby.inert = true;
    this.draw();
    if (!this.show) return this.reveal(results, welcomeGift);
    this.skip.hidden = false;
    this.skip.focus({ preventScroll: true });
    this.show.play(results, () => this.reveal(results, welcomeGift));
  }

  private toLobby(): void {
    this.show?.rest();
    this.result.hidden = true;
    this.lobby.classList.remove("is-away");
    this.lobby.inert = false;
    this.calls[1].focus({ preventScroll: true });
  }

  private reveal(results: readonly SummonedHero[], welcomeGift: SummonedHero | null = null): void {
    this.skip.hidden = true;
    if (results.length > 1) this.show?.rest();
    const count = results.length > 1 ? 10 : 1;
    this.result.className = `summon-result ${count === 1 ? "is-one" : "is-ten"}`;
    const again = press("panel-main summon-again", "", () => this.call(count));
    this.paintCall(again, count, STRINGS.callAgain(count));
    const buttons = el("div", "summon-row");
    buttons.append(again);
    if (count === 1) buttons.append(press("panel-close", STRINGS.heroes, () => this.actions.heroes(results[0]!.heroId)));
    buttons.append(press("panel-close", STRINGS.done, () => this.toLobby()));
    this.result.replaceChildren(...(count === 1 ? this.oneResult(results[0]!) : this.tenResults(results, welcomeGift)), buttons);
    this.result.hidden = false;
    (again.disabled ? buttons.querySelector<HTMLElement>("button:last-child")! : again).focus({ preventScroll: true });
  }

  private oneResult({ heroId, rarity, fresh }: SummonedHero): Node[] {
    const hero = HERO_FOR_TEMPLATE[heroId]!;
    return [
      rarityBadge(rarity),
      el("h2", "", heroArt(heroId).name),
      el("p", "summon-class", HERO_CLASS_TEXT[hero]),
      el("q", "", HERO_ANSWER[hero]),
      el("p", "summon-got", fresh ? STRINGS.newHero(firstName(heroId)) : STRINGS.echo(firstName(heroId), this.save.hero(heroId).souls)),
    ];
  }

  private tenResults(results: readonly SummonedHero[], welcomeGift: SummonedHero | null): Node[] {
    const grid = el("ul", "summon-grid");
    results.forEach(({ heroId, rarity, fresh }, i) => {
      const card = el("li", `summon-card is-${rarity}`);
      card.style.animationDelay = `${i * 0.05}s`;
      card.append(picture("", this.stage.artUrl(heroArt(heroId).portrait)), el("b", "", firstName(heroId)), el("small", "", fresh ? STRINGS.rarity[rarity] : STRINGS.oneSoul));
      if (fresh) card.append(el("i", "", STRINGS.fresh));
      grid.append(card);
    });
    if (!welcomeGift) return [el("h2", "", STRINGS.tenAnswered), grid];
    // Shown apart from the ten calls: it is not one of them and did not touch the Epic counter.
    const gift = el("div", `summon-gift is-${welcomeGift.rarity}`);
    const words = el("div", "");
    words.append(el("b", "", STRINGS.welcomeGiftTitle), el("span", "", STRINGS.welcomeGift(firstName(welcomeGift.heroId), STRINGS.rarity[welcomeGift.rarity])));
    gift.append(picture("", this.stage.artUrl(heroArt(welcomeGift.heroId).portrait)), words);
    return [el("h2", "", STRINGS.tenAnswered), grid, gift];
  }

  update(seconds: number): void {
    this.save.tickAuto(Date.now());
    this.show?.update(seconds);
  }

  resize(): void {
    this.show?.resize(this.root.clientWidth, this.root.clientHeight);
  }

  destroy(): void {
    this.closed = true;
    this.listeners.abort();
    this.root.remove();
  }
}
