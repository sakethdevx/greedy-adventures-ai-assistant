/**
 * db:seed: flatten src/data/greedy-adventures.json into the `packages` table. Idempotent:
 * rows are upserted by id, so re-running after a scrape updates prices and policies in place.
 *
 *   npm run db:seed              write to the database in DATABASE_URL
 *   npm run db:seed -- --dry-run build and validate the rows without touching any database
 */
import { getTableColumns, notInArray, sql } from "drizzle-orm";
import { loadEnv } from "./load-env";

loadEnv();

const dryRun = process.argv.includes("--dry-run");

async function main() {
  // Imported after loadEnv so DATABASE_URL is visible to anything that reads it at import time.
  const { site } = await import("../src/lib/data");
  const { buildPackageRows } = await import("../src/db/rows");
  const { packages } = await import("../src/db/schema");

  const rows = buildPackageRows(site);
  const ids = new Set(rows.map((r) => r.id));
  if (ids.size !== rows.length) throw new Error("duplicate package ids in the dataset");

  console.log(`${rows.length} packages from ${site.experiences.length} experiences`);
  for (const r of rows) {
    console.log(
      `  ${r.id.padEnd(40)} ${String(r.priceText).padEnd(10)} ${r.currency}  ${r.category}`,
    );
  }

  if (dryRun) {
    console.log("\nDry run: no database was touched.");
    return;
  }

  const { getDb } = await import("../src/db");
  const db = getDb();

  // On conflict, overwrite every column except the primary key with the incoming value.
  const columns = getTableColumns(packages);
  const set = Object.fromEntries(
    Object.entries(columns)
      .filter(([key]) => key !== "id")
      .map(([key, col]) => [key, sql.raw(`excluded."${col.name}"`)]),
  );
  await db.insert(packages).values(rows).onConflictDoUpdate({ target: packages.id, set });

  // Packages that left the dataset stay for old bookings but can no longer be booked.
  const retired = await db
    .update(packages)
    .set({ active: false })
    .where(notInArray(packages.id, [...ids]))
    .returning({ id: packages.id });

  console.log(`\nUpserted ${rows.length} active rows.`);
  if (retired.length > 0) {
    console.warn(
      `Retired ${retired.length} package(s) no longer in the dataset: ${retired.map((r) => r.id).join(", ")}`,
    );
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
