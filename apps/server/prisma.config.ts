import { defineConfig } from "prisma/config";

// The CLI only needs a URL for migrate commands; `prisma generate` works without one.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: { path: "prisma/migrations" },
  datasource: { url: process.env["DATABASE_URL"] ?? "postgresql://localhost:5432/valorspire_unset" },
});
