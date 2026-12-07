import { defineConfig } from "drizzle-kit";
import { loadEnv } from "./scripts/load-env";

loadEnv();

if (!process.env.DATABASE_URL) {
  throw new Error(
    "DATABASE_URL is not set. Create a Neon project, then add the connection string to .env.local " +
      "(see .env.example) before running db:push.",
  );
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle",
  dialect: "postgresql",
  dbCredentials: { url: process.env.DATABASE_URL },
});
