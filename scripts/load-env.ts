/**
 * Load .env.local then .env into process.env for scripts and drizzle-kit (Next loads them for
 * the app itself). Existing environment variables win, so CI and Vercel are never overridden.
 */
export function loadEnv(): void {
  for (const file of [".env.local", ".env"]) {
    try {
      process.loadEnvFile(file);
    } catch {
      // File not present: fine.
    }
  }
}
