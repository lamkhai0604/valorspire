import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

const local = (p: string) => fileURLToPath(new URL(p, import.meta.url));

export default defineConfig({
  resolve: {
    alias: {
      "@valorspire/sim": local("./packages/sim/src/index.ts"),
      "@valorspire/game-data": local("./packages/game-data/src/index.ts"),
    },
  },
  test: {
    include: ["packages/*/test/**/*.test.ts", "apps/*/test/**/*.test.ts"],
    // Server tests share one database, so test files run one at a time.
    fileParallelism: false,
  },
});
