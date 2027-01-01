import { CanvasSource, Container, GlProgram, Mesh, MeshGeometry, Geometry, RendererType, Shader, Sprite, Texture, type Application } from "pixi.js";
import { ARENA_SIZE } from "../../battle/stage.ts";
import type { Point } from "../../world/geometry.ts";
import { LIVING, type LivingPlaces } from "./places.ts";

/** The picture is a little larger than the field, so a shake never shows its edge. */
const OVERSCAN = 1.02;
/** Full red in the map of what moves stands for this many pixels. */
const MAX_REACH = 10;
/** As many units as push the grass aside. */
const FEET = 16;
const MAP_DETAIL = 0.25;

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
  move += map.g * vec2(sin(p.y * 0.42 - uTime * 2.6) * 2.2 + sin(p.y * 0.19 + uTime * 1.3) * 1.4, sin(p.x * 0.09 + uTime * 1.9) * 0.9);
  vec3 c = texture(uPicture, vUV - move / uSize).rgb;

  // A light runs over the grass with each gust.
  float green = smoothstep(-0.01, 0.1, c.g - c.r) * smoothstep(0.1, 0.3, c.g - c.b) * step(300.0, p.y);
  float band = smoothstep(0.52, 0.8, noise(vec2(p.x * 0.0042 - uTime * 0.42, p.y * 0.0105 + uTime * 0.05)));
  c += green * band * vec3(0.10, 0.12, 0.02);

  // Shade of clouds high above, slow and faint.
  float cloud = smoothstep(0.45, 0.85, noise(vec2(p.x * 0.0017 - uTime * 0.035, p.y * 0.0032 + 7.0)));
  c *= 1.0 - 0.13 * cloud * smoothstep(290.0, 420.0, p.y);

  // Glints on still water, and streaks that run down the falls.
  float glint = smoothstep(0.72, 0.9, noise(vec2(p.x * 0.085 + uTime * 0.5, p.y * 0.36 - uTime * 0.8)));
  c += map.g * glint * vec3(0.34, 0.42, 0.4);
  float streak = noise(vec2(p.x * 0.34, p.y * 0.075 - uTime * 3.4));
  c = mix(c, vec3(0.93, 1.0, 1.0), map.b * smoothstep(0.5, 0.85, streak) * 0.75);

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

/** Red is how far a plant sways, green is still water, blue is falling water. All edges are soft. */
function mapOf(places: LivingPlaces): HTMLCanvasElement {
  const { canvas, g } = canvasOf(ARENA_SIZE.width * MAP_DETAIL, ARENA_SIZE.height * MAP_DETAIL);
  g.fillStyle = "#000";
  g.fillRect(0, 0, canvas.width, canvas.height);
  g.scale(MAP_DETAIL, MAP_DETAIL);
  const spot = ([x, y, rx, ry]: readonly number[], rgb: string, alpha: number, core: number) => {
    g.save();
    g.translate(x!, y!);
    g.scale(rx!, ry!);
    const fill = g.createRadialGradient(0, 0, 0, 0, 0, 1);
    fill.addColorStop(0, `rgba(${rgb},${alpha})`);
    fill.addColorStop(core, `rgba(${rgb},${alpha})`);
    fill.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = fill;
    g.fillRect(-1, -1, 2, 2);
    g.restore();
  };
  for (const place of places.sway) spot(place, `${Math.round((place[4] / MAX_REACH) * 255)},0,0`, 1, 0.45);
  for (const place of places.hard) spot(place, "0,0,0", 1, 0.7);
  for (const place of places.water) spot(place, "0,255,0", 1, 0.75);
  for (const place of places.falls) spot(place, "0,0,255", 1, 0.6);
  return canvas;
}

/** Plants tufts on a jittered grid wherever the picture is green, in the picture's own colours. */
function grassGeometry(picture: Texture, { grass: { top, bottom, cell }, sway, hard }: LivingPlaces): Geometry {
  const { canvas, g } = canvasOf(ARENA_SIZE.width / 4, ARENA_SIZE.height / 4);
  g.drawImage(picture.source.resource as CanvasImageSource, 0, 0, canvas.width, canvas.height);
  const { data, width } = g.getImageData(0, 0, canvas.width, canvas.height);
  const roots: number[] = [];
  const blades: number[] = [];
  const colours: number[] = [];
  const indices: number[] = [];
  const roll = dice(7);
  // Not on stones, nor where the picture has plants of its own.
  const taken = (x: number, y: number) => [...sway, ...hard].some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1.05);
  // From the back to the front, so nearer blades cover those behind them.
  for (let y = top; y < bottom; y += cell * 0.55) {
    for (let x = cell / 2; x < ARENA_SIZE.width; x += cell) {
      const at = { x: x + (roll() - 0.5) * cell, y: y + (roll() - 0.5) * cell * 0.55 };
      const i = (Math.floor(at.y / 4) * width + Math.max(0, Math.min(width - 1, Math.floor(at.x / 4)))) * 4;
      const [r, green, b] = [data[i]! / 255, data[i + 1]! / 255, data[i + 2]! / 255];
      const lush = Math.min(1, Math.max(0, (green - r) / 0.085)) * (green - b > 0.2 ? 1 : 0);
      if (roll() > lush * 0.95 || taken(at.x, at.y)) continue;
      const near = 0.62 + ((at.y - top) / (bottom - top)) * 0.75;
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
 * A painted arena that moves: wind in the plants and over the grass, running water, light through the windows, petals.
 * It is only for the eye. On a renderer without these shaders, and on floors with no places, it is the plain picture.
 */
export class LivingArena {
  /** The ground, below everything. */
  readonly ground = new Container();
  /** What floats in front of the units. */
  readonly air = new Container();
  private readonly picture: Sprite | null = null;
  private readonly shaders: Shader[] = [];
  private readonly textures: Texture[] = [];
  private readonly flyers: Flyer[] = [];
  private readonly feet = new Float32Array(FEET * 3);

  constructor(app: Application, picture: Texture, floor: number, calm: boolean) {
    const places = LIVING[floor];
    if (!places || app.renderer.type !== RendererType.WEBGL) {
      this.picture = new Sprite(picture);
      this.picture.anchor.set(0.5);
      this.picture.position.set(ARENA_SIZE.width / 2, ARENA_SIZE.height / 2);
      this.picture.scale.set(OVERSCAN);
      this.ground.addChild(this.picture);
      return;
    }
    this.paint(picture, places);
    this.plant(picture, places);
    this.shine(places);
    // With reduced motion nothing hangs still in the air.
    if (!calm) this.fly(places);
  }

  private keep(canvas: HTMLCanvasElement): Texture {
    const texture = textureOf(canvas);
    this.textures.push(texture);
    return texture;
  }

  private paint(picture: Texture, places: LivingPlaces): void {
    const { width, height } = ARENA_SIZE;
    const edge = (OVERSCAN - 1) / 2;
    const [l, t, r, b] = [-width * edge, -height * edge, width * (1 + edge), height * (1 + edge)];
    const geometry = new MeshGeometry({ positions: new Float32Array([l, t, r, t, r, b, l, b]), uvs: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), indices: new Uint32Array([0, 1, 2, 0, 2, 3]) });
    const map = this.keep(mapOf(places));
    const shader = new Shader({
      glProgram: new GlProgram({ vertex: GROUND_VERTEX, fragment: GROUND_FRAGMENT, name: "living-ground", preferredFragmentPrecision: "highp" }),
      resources: {
        uPicture: picture.source,
        uMap: map.source,
        living: { uTime: { value: 0, type: "f32" }, uLight: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" }, uSize: { value: new Float32Array([width, height]), type: "vec2<f32>" } },
      },
    });
    this.shaders.push(shader);
    this.ground.addChild(new Mesh({ geometry, shader }));
  }

  private plant(picture: Texture, places: LivingPlaces): void {
    const shader = new Shader({
      glProgram: new GlProgram({ vertex: GRASS_VERTEX, fragment: GRASS_FRAGMENT, name: "living-grass" }),
      resources: {
        living: { uTime: { value: 0, type: "f32" }, uLight: { value: new Float32Array([1, 1, 1]), type: "vec3<f32>" }, uFeet: { value: this.feet, type: "vec3<f32>", size: FEET } },
      },
    });
    this.shaders.push(shader);
    this.ground.addChild(new Mesh({ geometry: grassGeometry(picture, places), shader }));
  }

  private shine(places: LivingPlaces): void {
    const shaft = canvasOf(64, 128);
    const across = shaft.g.createLinearGradient(0, 0, 64, 0);
    for (const [at, a] of [[0, 0], [0.3, 0.8], [0.55, 1], [1, 0]] as const) across.addColorStop(at, `rgba(255,244,196,${a})`);
    shaft.g.fillStyle = across;
    shaft.g.fillRect(0, 0, 64, 128);
    shaft.g.globalCompositeOperation = "destination-in";
    const down = shaft.g.createLinearGradient(0, 0, 0, 128);
    for (const [at, a] of [[0, 0.2], [0.25, 1], [1, 0]] as const) down.addColorStop(at, `rgba(0,0,0,${a})`);
    shaft.g.fillStyle = down;
    shaft.g.fillRect(0, 0, 64, 128);
    const beam = this.keep(shaft.canvas);
    places.shafts.forEach(({ from, to, width }, i) => {
      const sprite = new Sprite(beam);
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
    places.glows.forEach(({ x, y, radius, colour }, i) => {
      const sprite = new Sprite(ball);
      sprite.anchor.set(0.5);
      sprite.blendMode = "add";
      sprite.tint = colour;
      sprite.position.set(x, y);
      this.ground.addChild(sprite);
      this.flyers.push({
        sprite,
        move: (s, t) => {
          const beat = 0.5 + 0.5 * Math.sin(t * 1.6 + i * 1.3);
          s.alpha = 0.22 + 0.36 * beat;
          s.width = s.height = radius * (1.7 + 0.4 * beat);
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
    for (const { x, y, spread, colour } of places.blossoms) {
      // Those on the right blow off the field with the wind, so they start further out and drift the other way in eddies.
      const way = x > ARENA_SIZE.width * 0.7 ? -1 : 1;
      for (let n = 0; n < 8; n++) {
        const [start, life, size, sideways, spin] = [roll(), 9 + roll() * 6, 0.34 + roll() * 0.26, 260 + roll() * 320, 0.8 + roll() * 1.4];
        const from = x + (roll() - 0.5) * 2 * spread;
        const fall = 430 + roll() * 380;
        add(petal, (s, t) => {
          const k = (t / life + start) % 1;
          s.position.set(from + way * sideways * k + Math.sin(t * 1.3 + start * 20) * 24, y + fall * k + Math.sin(t * 2.1 + start * 9) * 9);
          s.rotation = t * spin + start * 6;
          s.scale.set(size * (0.35 + 0.65 * Math.abs(Math.sin(t * 1.7 + start * 12))), size);
          s.alpha = 0.95 * Math.min(1, k * 8, (1 - k) * 6);
        }).tint = colour;
      }
    }

    for (let n = 0; n < places.motes; n++) {
      const [x, y, start, speed, size] = [roll() * ARENA_SIZE.width, 300 + roll() * 560, roll() * 20, 0.5 + roll() * 0.6, 9 + roll() * 11];
      const sprite = add(this.glow(), (s, t) => {
        s.position.set(x + Math.sin(t * 0.31 * speed + start) * 70, y - ((t * 9 * speed + start * 30) % 160) + 80);
        const rise = ((t * 9 * speed + start * 30) % 160) / 160;
        s.alpha = Math.sin(rise * Math.PI) * (0.45 + 0.4 * Math.sin(t * 2.2 * speed + start));
        s.width = s.height = size;
      });
      sprite.tint = 0xfff0a0;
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
