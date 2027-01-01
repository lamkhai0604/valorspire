import { CanvasSource, Container, GlProgram, Mesh, MeshGeometry, Geometry, RendererType, Shader, Sprite, Texture, type Application } from "pixi.js";
import { ARENA_SIZE } from "../../battle/stage.ts";
import type { Point } from "../../world/geometry.ts";
import type { LivingPlaces } from "./places.ts";

/** An arena's picture is a little larger than the field, so a shake never shows its edge. */
const OVERSCAN = 1.02;
/** Full red in the map of what moves stands for this many pixels. */
const MAX_REACH = 10;
/** As many units as push the grass aside. */
const FEET = 16;
const MAP_DETAIL = 0.25;
/** A frame longer than this, for this many seconds more than quicker ones, and the arena stands still. */
const SLOW_FRAME = 1 / 24;
const SLOW_SECONDS = 2.5;
/** One long pause, as when the tab was away, counts as no more than this. */
const LONGEST_STEP = 0.1;
const SETTLING_SECONDS = 1.5;
/** Once a device could not keep up, the next fights start with the plain picture, until the page is loaded again. */
let struggling = false;
const SUNLIGHT = 0xfff4c4;
const FIRELIGHT = 0xff9a3c;

/** The wind, shared by the painted plants and the planted grass, so that one gust runs through both. */
const WIND = `
float wind(vec2 p, float t) {
  float gust = 0.55 + 0.45 * sin(p.x * 0.0052 - t * 1.15 + p.y * 0.004);
  float fine = sin(t * 2.3 + p.x * 0.031 + p.y * 0.017) * 0.6 + sin(t * 3.7 + p.x * 0.083 - p.y * 0.041) * 0.3;
  return gust * (0.55 + fine);
}`;

const GROUND_VERTEX = `#version 300 es
in vec2 aPosition;
in vec2 aUV;
out vec2 vUV;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
void main() {
  vUV = aUV;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(aPosition, 1.0)).xy, 0.0, 1.0);
}`;

const GROUND_FRAGMENT = `#version 300 es
in vec2 vUV;
out vec4 colour;
uniform sampler2D uPicture;
uniform sampler2D uMap;
uniform sampler2D uGlowMap;
uniform float uTime;
uniform vec3 uLight;
uniform vec2 uSize;
${WIND}
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void main() {
  vec2 p = vUV * uSize;
  vec4 map = texture(uMap, vUV);
  float reach = map.r * ${MAX_REACH.toFixed(1)};
  float w = wind(p, uTime);
  vec2 move = vec2(w, 0.28 * sin(uTime * 1.9 + p.x * 0.024)) * reach;
  if (map.g > 0.01) move += map.g * vec2(sin(p.y * 0.42 - uTime * 2.6) * 2.2 + sin(p.y * 0.19 + uTime * 1.3) * 1.4, sin(p.x * 0.09 + uTime * 1.9) * 0.9);
  vec4 burn = texture(uGlowMap, vUV);
  // Flames lick upwards, the more the higher.
  if (burn.r > 0.01) move += burn.r * vec2((noise(vec2(p.x * 0.07, p.y * 0.06 + uTime * 4.2)) - 0.5) * 15.0, (noise(vec2(p.x * 0.09 + 9.0, p.y * 0.05 + uTime * 3.1)) - 0.5) * 13.0);
  // The rift turns slowly in on itself.
  if (burn.g > 0.01) move += burn.g * 5.0 * vec2(sin(p.y * 0.045 + uTime * 1.5), cos(p.x * 0.04 - uTime * 1.2));
  vec3 c = texture(uPicture, vUV - move / uSize).rgb;
  c *= 1.0 + burn.r * 0.24 * (noise(vec2(p.x * 0.01, uTime * 7.0)) - 0.35);
  if (burn.g > 0.01) {
    float lit = smoothstep(0.04, 0.3, c.g - max(c.r, c.b));
    float flow = noise(vec2(p.x * 0.022 + sin(uTime * 0.6), p.y * 0.03 + uTime * 0.95));
    c += burn.g * lit * (smoothstep(0.35, 0.85, flow) * vec3(0.16, 0.5, 0.2) - vec3(0.05, 0.08, 0.05));
  }

  // A light runs over the grass with each gust.
  float green = smoothstep(-0.01, 0.1, c.g - c.r) * smoothstep(0.1, 0.3, c.g - c.b) * step(300.0, p.y);
  float band = smoothstep(0.52, 0.8, noise(vec2(p.x * 0.0042 - uTime * 0.42, p.y * 0.0105 + uTime * 0.05)));
  c += green * band * vec3(0.10, 0.12, 0.02);

  // Shade of clouds high above, slow and faint.
  float cloud = smoothstep(0.45, 0.85, noise(vec2(p.x * 0.0017 - uTime * 0.035, p.y * 0.0032 + 7.0)));
  c *= 1.0 - 0.13 * cloud * smoothstep(290.0, 420.0, p.y);

  // Glints on still water, and streaks that run down the falls.
  if (map.g > 0.01) {
    float glint = smoothstep(0.72, 0.9, noise(vec2(p.x * 0.085 + uTime * 0.5, p.y * 0.36 - uTime * 0.8)));
    c += map.g * glint * vec3(0.34, 0.42, 0.4);
  }
  if (map.b > 0.01) {
    float streak = noise(vec2(p.x * 0.34, p.y * 0.075 - uTime * 3.4));
    c = mix(c, vec3(0.93, 1.0, 1.0), map.b * smoothstep(0.5, 0.85, streak) * 0.75);
  }

  colour = vec4(c * uLight, 1.0);
}`;

const GRASS_VERTEX = `#version 300 es
in vec2 aRoot;
in vec4 aBlade;
in vec3 aColour;
out vec4 vColour;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform float uTime;
uniform vec3 uLight;
uniform vec3 uFeet[${FEET}];
${WIND}
void main() {
  float side = aBlade.x, up = aBlade.y, height = aBlade.z, lean = aBlade.w;
  vec2 push = vec2(0.0);
  for (int i = 0; i < ${FEET}; i++) {
    vec2 away = (aRoot - uFeet[i].xy) * vec2(1.0, 2.1);
    float d = length(away);
    push += away / max(d, 1.0) * max(0.0, 1.0 - d / 62.0) * uFeet[i].z;
  }
  float pressed = min(1.0, length(push));
  float bend = lean + wind(aRoot, uTime) * 0.62 * (1.0 - 0.6 * pressed) + clamp(push.x, -1.0, 1.0) * 1.25;
  vec2 p = aRoot + vec2(side + bend * height * up * up, -height * up * (1.0 - 0.5 * pressed) * (1.0 - 0.12 * bend * bend * up));
  // The foot fades into the painted ground.
  float solid = smoothstep(0.0, 0.4, up);
  vColour = vec4(aColour * uLight, 1.0) * solid;
  gl_Position = vec4((uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(p, 1.0)).xy, 0.0, 1.0);
}`;

const GRASS_FRAGMENT = `#version 300 es
in vec4 vColour;
out vec4 colour;
void main() { colour = vColour; }`;

/** Steady numbers in place of chance, so an arena looks the same each time. */
function dice(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let x = Math.imul(s ^ (s >>> 15), 1 | s);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
  };
}

function canvasOf(width: number, height: number): { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D } {
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(width);
  canvas.height = Math.round(height);
  return { canvas, g: canvas.getContext("2d", { willReadFrequently: true })! };
}

const textureOf = (canvas: HTMLCanvasElement): Texture => new Texture({ source: new CanvasSource({ resource: canvas, autoGenerateMipmaps: true }) });

type Spot = (place: readonly number[], rgb: string, core: number) => void;

/** A small black picture of the arena, and a brush for soft ellipses on it. */
function blankMap(): { canvas: HTMLCanvasElement; g: CanvasRenderingContext2D; spot: Spot } {
  const { canvas, g } = canvasOf(ARENA_SIZE.width * MAP_DETAIL, ARENA_SIZE.height * MAP_DETAIL);
  g.fillStyle = "#000";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(MAP_DETAIL, MAP_DETAIL);
  const spot: Spot = ([x, y, rx, ry], rgb, core) => {
    g.save();
    g.translate(x!, y!);
    g.scale(rx!, ry!);
    const fill = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    fill.addColorStop(0, `rgba(${rgb},1)`);
    fill.addColorStop(core, `rgba(${rgb},1)`);
    fill.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = fill;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  return { canvas, g, spot };
}

/** Red is how far a plant or a cloth sways, green is still water, blue is falling water. All edges are soft. */
function mapOf(places: LivingPlaces): HTMLCanvasElement {
  const { canvas, g, spot } = blankMap();
  const red = (reach: number) => `${Math.round((reach / MAX_REACH) * 255)},0,0`;
  for (const place of places.sway) spot(place, red(place[4]), 0.45);
  for (const place of places.hard) spot(place, "0,0,0", 0.7);
  // A cloth is held at its top, and its foot goes furthest.
  for (const [x, top, width, height, reach] of places.cloths) {
    const fill = g.createLinearGradient(0, top, 0, top + height);
    fill.addColorStop(0, `rgba(${red(reach)},0)`);
    fill.addColorStop(1, `rgba(${red(reach)},1)`);
    g.fillStyle = fill;
    g.fillRect(x - width / 2 - 5, top, width + 10, height + 8);
  }
  for (const place of places.water) spot(place, "0,255,0", 0.75);
  for (const place of places.falls) spot(place, "0,0,255", 0.6);
  return canvas;
}

/** Red is fire, green is the rift. */
function glowMapOf(places: LivingPlaces): HTMLCanvasElement {
  const { canvas, spot } = blankMap();
  for (const place of places.rifts) spot(place, "0,255,0", 0.6);
  for (const { x, y, size } of places.fires) spot([x, y - size * 0.15, size * 0.85, size], "255,0,0", 0.5);
  return canvas;
}

/** Plants tufts on a jittered grid wherever the picture is green, in the picture's own colours. */
function grassGeometry(picture: Texture, { top, bottom, cell, dry, size = 1 }: NonNullable<LivingPlaces["grass"]>, { sway, hard, water, bare = [] }: LivingPlaces): Geometry {
  const { canvas, g } = canvasOf(ARENA_SIZE.width / 4, ARENA_SIZE.height / 4);
  g.drawImage(picture.source.resource as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  const { data, width } = g.getImageData(0, 0, canvas.width, canvas.height);
  const roots: number[] = [];
  const blades: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const roll = dice(7);
  // Not on stones, nor where the picture has plants of its own.
  const taken = (x: number, y: number) => [...sway, ...hard, ...bare, ...water].some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1.05);
  // From the back to the front, so nearer blades cover those behind them.
  for (let y = top; y < bottom; y += cell * 0.55) {
    for (let x = cell / 2; x < ARENA_SIZE.width; x += cell) {
      const at = { x: x + (roll() - 0.5) * cell, y: y + (roll() - 0.5) * cell * 0.55 };
      const i = (Math.floor(at.y / 4) * width + Math.max(0, Math.min(width - 1, Math.floor(at.x / 4)))) * 4;
      const [r, green, b] = [data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255];
      const lush = Math.min(1, Math.max(0, (green - r + dry) / 0.085)) * (green - b > 0.2 ? 1 : 0);
      if (roll() > lush * 0.95 || taken(at.x, at.y)) continue;
      const near = (0.62 + ((at.y - top) / (bottom - top)) * 0.75) * size;
      const count = 3 + Math.floor(roll() * 4);
      for (let n = 0; n < count; n++) {
        const height = (14 + roll() * 16) * near * (0.55 + 0.45 * lush);
        const half = (1.7 + roll() * 1.1) * near;
        const off = (n - (count - 1) / 2) * 3 * near + (roll() - 0.5) * 2;
        const lean = (n - (count - 1) / 2) * 0.28 + (roll() - 0.5) * 0.35;
        const fresh = 0.94 + roll() * 0.24;
        const start = roots.length / 2;
        for (const [side, up] of [[-half, 0], [half, 0], [-half * 0.72, 0.5], [half * 0.72, 0.5], [0, 1]] as const) {
          roots.push(at.x + off, at.y);
          blades.push(side, up, height, lean);
          // Dark at the foot, sunlit at the tip.
          const light = (0.8 + 0.42 * up) * fresh;
          colours.push(Math.min(1, r * light * (0.82 + 0.22 * up)), Math.min(1, green * light), b * light * 0.8);
        }
        indices.push(start, start + 1, start + 2, start + 1, start + 3, start + 2, start + 2, start + 3, start + 4);
      }
    }
  }
  return new Geometry({
    attributes: {
      aRoot: { buffer: new Float32Array(roots), format: "float32x2" },
      aBlade: { buffer: new Float32Array(blades), format: "float32x4" },
      aColour: { buffer: new Float32Array(colours), format: "float32x3" },
    },
    indexBuffer: new Uint32Array(indices),
  });
}

interface Flyer {
  sprite: Sprite;
  move: (sprite: Sprite, t: number) => void;
}

/**
 * A painted arena, or the base, that moves: wind in the plants and over the grass, running water, light through the windows, petals.
 * It is only for the eye. On a renderer without these shaders, and on floors with no places, it is the plain picture.
 */
export class LivingArena {
  /** The ground, below everything. */
  readonly ground = new Container();
  /** What floats in front of the units. */
  readonly air = new Container();
  private readonly painting: Texture;
  private readonly overscan: number;
  private picture: Sprite | null = null;
  private lastClock: number | null = null;
  private slow = 0;
  private seen = 0;
  private readonly shaders: Shader[] = [];
  private readonly textures: Texture[] = [];
  private readonly flyers: Flyer[] = [];
  private readonly feet = new Float32Array(FEET * 3);

  constructor(app: Application, picture: Texture, places: LivingPlaces | undefined, calm: boolean, overscan = OVERSCAN) {
    this.overscan = overscan;
    this.painting = picture;
    if (!places || struggling || app.renderer.type !== RendererType.WEBGL) {
      this.stand();
      return;
    }
    this.paint(picture, places);
    this.plant(picture, places);
    this.shine(places);
    // With reduced motion nothing hangs still in the air.
    if (!calm) this.fly(places);
  }

  /** The plain picture, in place of everything that moves. */
  private stand(): void {
    for (const child of [...this.ground.removeChildren(), ...this.air.removeChildren()]) child.destroy();
    this.flyers.length = 0;
    const still = new Sprite(this.painting);
    still.anchor.set(0.5);
    still.position.set(ARENA_SIZE.width / 2, ARENA_SIZE.height / 2);
    still.scale.set(this.overscan);
    this.ground.addChild(still);
    this.picture = still;
  }

  /** True once a device has shown, over a few seconds, that it cannot keep up. */
  private tooSlow(clock: number): boolean {
    const step = this.lastClock === null ? 0 : Math.min(LONGEST_STEP, clock - this.lastClock);
    this.lastClock = clock;
    // Loading makes the first moments uneven on any device.
    this.seen += step;
    if (this.seen < SETTLING_SECONDS) return false;
    this.slow = Math.max(0, this.slow + (step > SLOW_FRAME ? step : -step));
    return this.slow > SLOW_SECONDS;
  }

  private keep(canvas: HTMLCanvasElement): Texture {
    const texture = textureOf(canvas);
    this.textures.push(texture);
    return texture;
  }

  private paint(picture: Texture, places: LivingPlaces): void {
    const { width, height } = ARENA_SIZE;
    const edge = (this.overscan - 1) / 2;
    const [l, t, r, b] = [-width * edge, -height * edge, width * (1 + edge), height * (1 + edge)];
    const geometry = new MeshGeometry({ positions: new Float32Array([l, t, r, t, r, b, l, b]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
    const map = this.keep(mapOf(places));
    const shader = new Shader({
      glProgram: new GlProgram({ vertex: GROUND_VERTEX, fragment: GROUND_FRAGMENT, name: "living-ground", preferredFragmentPrecision: "highp" }),
      resources: {
        uPicture: picture.source,
        uMap: map.source,
        uGlowMap: this.keep(glowMapOf(places)).source,
        living: { uTime: { value: 0, type: "f32" }, uLight: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" }, uSize: { value: new Float32Array([width, height]), type: "vec2<f32>" } },
      },
    });
    this.shaders.push(shader);
    this.ground.addChild(new Mesh({ geometry, shader }));
  }

  private plant(picture: Texture, places: LivingPlaces): void {
    if (!places.grass) return;
    const shader = new Shader({
      glProgram: new GlProgram({ vertex: GRASS_VERTEX, fragment: GRASS_FRAGMENT, name: "living-grass" }),
      resources: {
        living: { uTime: { value: 0, type: "f32" }, uLight: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" }, uFeet: { value: this.feet, type: "vec3<f32>", size: FEET } },
      },
    });
    this.shaders.push(shader);
    this.ground.addChild(new Mesh({ geometry: grassGeometry(picture, places.grass, places), shader }));
  }

  private shine(places: LivingPlaces): void {
    const shaft = canvasOf(64, 128);
    const across = shaft.g.createLinearGradient(0, 0, 64, 0);
    for (const [at, a] of [[0, 0], [0.3, 0.8], [0.55, 1], [1, 0]] as const) across.addColorStop(at, `rgba(255,255,255,${a})`);
    shaft.g.fillStyle = across;
    shaft.g.fillRect(0, 0, 64, 128);
    shaft.g.globalCompositeOperation = "destination-in";
    const down = shaft.g.createLinearGradient(0, 0, 0, 128);
    for (const [at, a] of [[0, 0.2], [0.25, 1], [1, 0]] as const) down.addColorStop(at, `rgba(0,0,0,${a})`);
    shaft.g.fillStyle = down;
    shaft.g.fillRect(0, 0, 64, 128);
    const beam = this.keep(shaft.canvas);
    places.shafts.forEach(({ from, to, width, colour = SUNLIGHT }, i) => {
      const sprite = new Sprite(beam);
      sprite.tint = colour;
      sprite.anchor.set(0.5, 0);
      sprite.blendMode = "add";
      sprite.position.set(from[0], from[1]);
      sprite.rotation = Math.atan2(from[0] - to[0], to[1] - from[1]);
      sprite.height = Math.hypot(to[0] - from[0], to[1] - from[1]);
      this.ground.addChild(sprite);
      this.flyers.push({
        sprite,
        move: (s, t) => {
          s.alpha = 0.2 + 0.11 * Math.sin(t * 0.55 + i * 1.9);
          s.width = width * (1.5 + 0.2 * Math.sin(t * 0.34 + i));
        },
      });
    });

    const ball = this.glow();
    // Each fire lights the ground before it.
    const fires = places.fires.map(({ x, y, size }) => ({ x, y: y + size * 0.4, radius: size * 2.6, colour: FIRELIGHT, flicker: true }));
    [...places.glows, ...fires].forEach(({ x, y, radius, colour, flicker }, i) => {
      const sprite = new Sprite(ball);
      sprite.anchor.set(0.5);
      sprite.blendMode = "add";
      sprite.tint = colour;
      sprite.position.set(x, y);
      this.ground.addChild(sprite);
      this.flyers.push({
        sprite,
        move: (s, t) => {
          const beat = flicker ? 0.5 + 0.3 * Math.sin(t * 7.3 + i * 2.1) + 0.2 * Math.sin(t * 12.7 + i) : 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.3);
          s.alpha = 0.22 + 0.36 * beat;
          s.width = s.height = radius * (flicker ? 1.9 + 0.14 * beat : 1.7 + 0.4 * beat);
        },
      });
    });
  }

  private ball: Texture | null = null;

  private glow(): Texture {
    if (this.ball) return this.ball;
    const { canvas, g } = canvasOf(64, 64);
    const fill = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    for (const [at, a] of [[0, 1], [0.2, 0.62], [0.5, 0.18], [1, 0]] as const) fill.addColorStop(at, `rgba(255,255,255,${a})`);
    g.fillStyle = fill;
    g.fillRect(0, 0, 64, 64);
    return (this.ball = this.keep(canvas));
  }

  /** A maple leaf for autumn, a simple one for summer. */
  private leafOf(shape: "maple" | "leaf"): Texture {
    const { canvas, g } = canvasOf(32, 32);
    g.fillStyle = "#fff";
    g.strokeStyle = "rgba(70,30,10,.55)";
    g.lineWidth = 1.5;
    g.beginPath();
    if (shape === "maple") {
      const points = 5;
      for (let i = 0; i < points * 2; i++) {
        const turn = (i / (points * 2)) * Math.PI * 2 - Math.PI / 2;
        // The top lobe is the longest and the two beside the stem the shortest.
        const reach = i % 2 === 1 ? 6 : i === 0 ? 14 : i === 2 || i === 8 ? 13 : 10;
        g.lineTo(16 + Math.cos(turn) * reach, 16 + Math.sin(turn) * reach);
      }
      g.closePath();
      g.moveTo(16, 20);
      g.lineTo(17, 31);
    } else {
      g.moveTo(3, 16);
      g.quadraticCurveTo(16, 3, 29, 16);
      g.quadraticCurveTo(16, 29, 3, 16);
    }
    g.fill();
    g.stroke();
    return this.keep(canvas);
  }

  private fly(places: LivingPlaces): void {
    const roll = dice(23);
    const add = (texture: Texture, move: Flyer["move"]): Sprite => {
      const sprite = new Sprite(texture);
      sprite.anchor.set(0.5);
      this.air.addChild(sprite);
      this.flyers.push({ sprite, move });
      return sprite;
    };

    const leaf = canvasOf(32, 32);
    leaf.g.fillStyle = "#fff";
    leaf.g.beginPath();
    leaf.g.moveTo(16, 3);
    leaf.g.bezierCurveTo(29, 9, 27, 24, 16, 29);
    leaf.g.bezierCurveTo(5, 24, 3, 9, 16, 3);
    leaf.g.fill();
    leaf.g.strokeStyle = "rgba(190,90,130,.5)";
    leaf.g.lineWidth = 1.6;
    leaf.g.stroke();
    const petal = this.keep(leaf.canvas);
    const leaves = { petal, maple: this.leafOf("maple"), leaf: this.leafOf("leaf") };
    for (const { x, y, spread, colours, shape = "petal", count = 8 } of places.blossoms) {
      // Those on the right blow off the field with the wind, so they start further out and drift the other way in eddies.
      const way = x > ARENA_SIZE.width * 0.7 ? -1 : 1;
      for (let n = 0; n < count; n++) {
        const [start, life, size, sideways, spin] = [roll(), 9 + roll() * 6, (0.34 + roll() * 0.26) * (shape === "petal" ? 1 : 1.75), 260 + roll() * 320, 0.8 + roll() * 1.4];
        const from = x + (roll() - 0.5) * 2 * spread;
        const fall = 430 + roll() * 380;
        add(leaves[shape], (s, t) => {
          const k = (t / life + start) % 1;
          s.position.set(from + way * sideways * k + Math.sin(t * 1.3 + start * 20) * 24, y + fall * k + Math.sin(t * 2.1 + start * 9) * 9);
          s.rotation = t * spin + start * 6;
          s.scale.set(size * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + start * 12))), size);
          s.alpha = 0.95 * Math.min(1, k * 8, (1 - k) * 6);
        }).tint = colours[n % colours.length]!;
      }
    }

    for (const { x, y, size } of places.fires) {
      for (let n = 0; n < 5; n++) {
        const [start, life, drift, grain] = [roll(), 1.4 + roll() * 1.3, (roll() - 0.3) * 46, 4 + roll() * 4];
        const ember = add(this.glow(), (s, t) => {
          const k = (t / life + start) % 1;
          s.position.set(x + (start - 0.5) * size + drift * k + Math.sin(t * 5 + start * 30) * 4, y - size * 0.4 - k * size * 3.4);
          s.alpha = (1 - k) * Math.min(1, k * 10);
          s.width = s.height = grain * (1.5 - k * 0.6);
        });
        ember.tint = 0xffb04a;
        ember.blendMode = "add";
      }
    }

    for (const { x, y } of places.smoke ?? []) {
      for (let n = 0; n < 6; n++) {
        const [start, off] = [n / 6, (roll() - 0.5) * 5];
        const puff = add(this.glow(), (s, t) => {
          const k = (t / 5.2 + start) % 1;
          s.position.set(x + off + k * k * 46 + Math.sin(t * 1.1 + start * 9) * 5 * k, y - k * 84);
          s.alpha = 0.5 * Math.min(1, k * 7) * (1 - k);
          s.width = s.height = 13 + k * 42;
        });
        puff.tint = 0xf4f1ea;
      }
    }

    for (const { x, y, width } of places.mist) {
      for (let n = 0; n < 7; n++) {
        const [start, life, off] = [roll(), 2.2 + roll() * 1.6, (roll() - 0.5) * width];
        const puff = add(this.glow(), (s, t) => {
          const k = (t / life + start) % 1;
          s.position.set(x + off * (1 + k * 0.5), y - k * 26);
          s.alpha = 0.34 * Math.sin(k * Math.PI);
          s.width = width * (0.5 + k * 0.7);
          s.height = s.width * 0.55;
        });
        puff.tint = 0xe6fbff;
      }
    }

    for (let n = 0; n < places.motes.count; n++) {
      const [x, y, start, speed, size] = [roll() * ARENA_SIZE.width, 300 + roll() * 560, roll() * 20, 0.5 + roll() * 0.6, 9 + roll() * 11];
      const sprite = add(this.glow(), (s, t) => {
        s.position.set(x + Math.sin(t * 0.31 * speed + start) * 70, y - ((t * 9 * speed + start * 30) % 160) + 80);
        const rise = ((t * 9 * speed + start * 30) % 160) / 160;
        s.alpha = Math.sin(rise * Math.PI) * (0.45 + 0.4 * Math.sin(t * 2.2 * speed + start));
        s.width = s.height = size;
      });
      sprite.tint = places.motes.colour;
      sprite.blendMode = "add";
    }

    const wing = canvasOf(32, 32);
    wing.g.fillStyle = "#fff";
    wing.g.strokeStyle = "rgba(40,40,70,.75)";
    wing.g.lineWidth = 2;
    for (const [cx, cy, rx, ry, turn] of [[17, 11, 13, 8, -0.5], [13, 22, 9, 6, 0.5]] as const) {
      wing.g.beginPath();
      wing.g.ellipse(cx, cy, rx, ry, turn, 0, Math.PI * 2);
      wing.g.fill();
      wing.g.stroke();
    }
    const wings = this.keep(wing.canvas);
    places.butterflies.forEach(({ x, y, colour }, i) => {
      for (const side of [-1, 1]) {
        const sprite = add(wings, (s, t) => {
          const at = t * 0.5 + i * 2.4;
          s.position.set(x + Math.sin(at) * 92 + Math.sin(at * 2.7) * 22, y + Math.sin(at * 1.9) * 26 - Math.abs(Math.sin(t * 4.5 + i)) * 7);
          s.scale.set(side * 0.44 * (0.25 + 0.75 * Math.abs(Math.sin(t * 9 + i))), 0.44);
          s.rotation = Math.cos(at) * 0.35;
        });
        sprite.anchor.set(0.08, 0.5);
        sprite.tint = colour;
      }
    });
  }

  /** `clock` is real time, so the wind goes on while the fight stands still. `light` multiplies the picture; `feet` push the grass aside. */
  update(clock: number, light: number, feet: readonly Point[]): void {
    if (!this.picture && this.tooSlow(clock)) {
      struggling = true;
      this.stand();
    }
    if (this.picture) {
      this.picture.tint = light;
      return;
    }
    const rgb = [(light >> 16) / 255, ((light >> 8) & 255) / 255, (light & 255) / 255];
    for (let i = 0; i < FEET; i++) {
      const at = feet[i];
      this.feet.set(at ? [at.x, at.y, 1] : [0, -9999, 0], i * 3);
    }
    for (const shader of this.shaders) {
      const { uniforms } = shader.resources["living"] as { uniforms: { uTime: number; uLight: Float32Array } };
      uniforms.uTime = clock;
      uniforms.uLight.set(rgb);
    }
    for (const { sprite, move } of this.flyers) {
      move(sprite, clock + 40);
      if (sprite.blendMode === "add") sprite.alpha *= rgb[0]!;
    }
    this.air.alpha = rgb[0]!;
  }

  /** The containers go with the stage they are on. */
  destroy(): void {
    for (const shader of this.shaders) shader.destroy();
    for (const texture of this.textures) texture.destroy(true);
  }
}
