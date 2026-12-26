/**
 * Builds the web client into one HTML file with the code, fonts and art inside,
 * so it can be opened without a server: npm run client:single
 * The output contains private art. Git ignores it; do not publish it.
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { extname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "vite";

const root = fileURLToPath(new URL("../apps/client", import.meta.url));
const artDir = join(root, "public/art");
const MIME: Record<string, string> = { ".png": "image/png", ".webp": "image/webp" };

let artFiles: string[];
try {
  artFiles = readdirSync(artDir);
} catch {
  console.error("No art found. Run npm run art:sync -- <path to ai-workspace> first.");
  process.exit(1);
}
const art = Object.fromEntries(artFiles.map((f) => [f, `data:${MIME[extname(f)]};base64,${readFileSync(join(artDir, f)).toString("base64")}`]));

const result = await build({
  root,
  logLevel: "warn",
  build: { write: false, copyPublicDir: false, assetsInlineLimit: Number.MAX_SAFE_INTEGER, cssCodeSplit: false, rollupOptions: { output: { codeSplitting: false } } },
});
const output = (Array.isArray(result) ? result : [result]).flatMap((r) => ("output" in r ? r.output : []));
const scripts = output.filter((o) => o.type === "chunk");
if (scripts.length !== 1) throw new Error(`expected one script, got ${scripts.length}`);
const css = output.filter((o) => o.type === "asset" && o.fileName.endsWith(".css")).map((o) => String((o as { source: unknown }).source)).join("\n");
// A literal closing tag inside a string would end the script element early.
const inline = (code: string) => code.replace(/<\/(script|style)/gi, "<\\/$1");

const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>Valorspire</title>
<style>${css}</style>
</head>
<body>
<div id="stage"></div>
<div id="hud"></div>
<script>globalThis.VALORSPIRE_ART = ${JSON.stringify(art)};</script>
<script type="module">${inline(scripts[0]!.code)}</script>
</body>
</html>
`;
const outDir = join(root, "dist-single");
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, "valorspire.html"), html);
console.log(`apps/client/dist-single/valorspire.html, ${(html.length / 1e6).toFixed(1)} MB`);
