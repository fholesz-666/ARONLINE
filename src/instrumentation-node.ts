/**
 * Spouští se jednou při startu serveru (jen Node.js runtime): migrace databáze a doplnění ceníku.
 */
export async function runStartupTasks() {
  if (process.env.AUTO_MIGRATE === "false" || !process.env.DATABASE_URL) return;
  const path = await import("node:path");
  const { Client } = await import("pg");
  const { drizzle } = await import("drizzle-orm/node-postgres");
  const { migrate } = await import("drizzle-orm/node-postgres/migrator");
  const { seedProducts } = await import("./server/services/billing");
  const { sslOptions } = await import("./server/db");

  const client = new Client({ connectionString: process.env.DATABASE_URL, ssl: sslOptions() });
  await client.connect();
  try {
    // zámek na jednom spojení – brání souběžným migracím při více instancích
    await client.query("select pg_advisory_lock(727301)");
    await migrate(drizzle(client), { migrationsFolder: path.join(process.cwd(), "drizzle") });
    await seedProducts(false);
    console.log(JSON.stringify({ level: "info", event: "startup_migrations_done" }));
    // úklid nedokončených účtů hostů – při startu a pak jednou denně
    const { purgeSecurityLogs, purgeStaleGuests } = await import("./server/services/auth");
    const purge = () =>
      Promise.all([purgeStaleGuests(), purgeSecurityLogs()]).catch((err) =>
        console.error(JSON.stringify({ level: "error", event: "guest_purge_failed", message: err instanceof Error ? err.message : String(err) })),
      );
    void purge();
    setInterval(purge, 24 * 3600 * 1000).unref();
    // úlohy plateb – krátce po startu a pak každou hodinu
    const { runPaymentJobs } = await import("./server/services/payment-jobs");
    const jobs = () =>
      runPaymentJobs().catch((err) =>
        console.error(JSON.stringify({ level: "error", event: "payment_jobs_failed", message: err instanceof Error ? err.message : String(err) })),
      );
    setTimeout(jobs, 60_000).unref();
    setInterval(jobs, 3600 * 1000).unref();
  } catch (e) {
    console.error(JSON.stringify({ level: "error", event: "startup_migrations_failed", message: e instanceof Error ? e.message : String(e) }));
    throw e;
  } finally {
    await client.query("select pg_advisory_unlock(727301)").catch(() => undefined);
    await client.end().catch(() => undefined);
  }
}
