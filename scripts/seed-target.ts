// Which databases the demonstration scripts may write to. A loopback database always; a hosted demo database only
// when DEMO_SEED_REMOTE=true is set for that one command (README §13). Never in production mode.
const loopback = ["127.0.0.1", "localhost", "[::1]", "::1"];

export const hostedSeed = () => process.env.DEMO_SEED_REMOTE === "true";

export function assertSeedTarget(databaseUrl: string, what = "Demonstration seeding") {
  if (process.env.NODE_ENV === "production") throw new Error(`${what} is disabled in production mode.`);
  const host = new URL(databaseUrl).hostname;
  if (!loopback.includes(host) && !hostedSeed()) throw new Error(`${what} only targets a local database (set DEMO_SEED_REMOTE=true for the hosted demo).`);
}
