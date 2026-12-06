import { execFileSync } from "node:child_process";
import { Pool } from "pg";
import { getServerEnv } from "../../src/services/env";
import { assertBrowserTestDatabase } from "../../scripts/e2e-environment";

// Once per run: drop portal-made content, seed university structure, provision example people (idempotent), clear local rate-limit counters.
export default async function globalSetup() {
  const isolated=assertBrowserTestDatabase(getServerEnv().DATABASE_URL);
  const admin=new Pool({connectionString:isolated.adminUrl,connectionTimeoutMillis:3000,query_timeout:5000,max:1});
  try {
    const found=await admin.query("SELECT 1 FROM pg_database WHERE datname=$1",[isolated.databaseName]);
    // databaseName is restricted to [a-z0-9_] by the shared validator; no user SQL is interpolated.
    if(!found.rowCount)await admin.query('CREATE DATABASE "'+isolated.databaseName+'"');
  }finally{await admin.end();}
  execFileSync(process.execPath,["node_modules/prisma/build/index.js","migrate","deploy"],{stdio:"inherit"});
  for (const script of ["scripts/reset-local-content.ts", "prisma/seed.ts", "scripts/provision-local.ts", "scripts/seed-demo-students.ts", "scripts/seed-result-components.ts", "scripts/reset-local-rate-limits.ts"])
    execFileSync(process.execPath, ["node_modules/tsx/dist/cli.mjs", script], { stdio: "inherit" });
}
