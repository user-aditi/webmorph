// Local/test-only persona provisioning. Non-student fixture memberships support
// relational teaching data and negative access tests; they have no product portal. Creates example accounts and university memberships.
// Generated passwords go to an ignored credentials file; they are never printed or committed.
import { randomBytes, randomUUID } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { hashPassword } from "better-auth/crypto";
import personaFixture from "../fixtures/university/personas.json";
import institutionFixture from "../fixtures/university/institution.json";
import { institutionFixtureSchema, personaFixtureSchema, validateUniversityFixtures } from "../src/contracts/university";
import { getAuth, getAuthOrigin } from "../src/services/auth";
import { getDatabase } from "../src/services/database";
import { getServerEnv } from "../src/services/env";
import { assertBrowserTestDatabase } from "./e2e-environment";
import { assertSeedTarget, hostedSeed } from "./seed-target";
import { demoStudents } from "../src/services/demo-sign-in";

const args = process.argv.slice(2);
const resetPasswords = args.includes("--reset-passwords");
// A hosted demo keeps its own file, so provisioning it never replaces the local accounts' passwords.
const credentialsPath = path.resolve(".local", process.env.WEBMORPH_E2E==="1" ? "e2e-personas.json" : hostedSeed() ? "hosted-personas.json" : "personas.json");
type Credentials = { version: 1; origin: string; accounts: Record<string, { email: string; password: string }> };

function assertLocalOnly() {
  if(process.env.WEBMORPH_E2E==="1")assertBrowserTestDatabase(getServerEnv().DATABASE_URL);
  getAuthOrigin(); // Throws unless the auth origin is loopback, or HTTPS on a restricted demo host (README §14).
  assertSeedTarget(getServerEnv().DATABASE_URL, "Persona provisioning");
}
function readCredentials(): Credentials {
  try {
    const value = JSON.parse(fs.readFileSync(credentialsPath, "utf8")) as Credentials;
    if (value.version === 1 && value.accounts) return value;
  } catch { /* Missing or unreadable file starts fresh. */ }
  return { version: 1, origin: getAuthOrigin(), accounts: {} };
}
const newPassword = () => randomBytes(18).toString("base64url");

async function main() {
  assertLocalOnly();
  const institution = institutionFixtureSchema.parse(institutionFixture);
  const fixture = personaFixtureSchema.parse(personaFixture);
  const problems = validateUniversityFixtures(institution, fixture);
  if (problems.length) throw new Error("Persona fixture problems:\n- " + problems.join("\n- "));
  const db = getDatabase(), auth = getAuth(), institutionId = institution.institution.id;
  if (!await db.institution.findUnique({ where: { id: institutionId } })) throw new Error("Run npm run db:seed first; the university structure is missing.");

  const credentials = readCredentials();
  const summary = { created: 0, passwordsReset: 0, membershipsChanged: 0, unknownPasswords: [] as string[] };
  for (const persona of fixture.personas) {
    let user = await db.user.findUnique({ where: { email: persona.email } });
    // Only the three example students can sign in. Everyone else in the fixture (teaching staff, who teach the groups and
    // post updates, and the extra student used by access tests) stays as a record with no password. The browser-test
    // database keeps their passwords for the negative access tests.
    const recordOnly = process.env.WEBMORPH_E2E !== "1" && !demoStudents.some((d) => d.key === persona.key);
    if (recordOnly) {
      if (!user) { user = await db.user.create({ data: { id: randomUUID(), name: persona.name, email: persona.email } }); summary.created++; }
      await db.account.deleteMany({ where: { userId: user.id, providerId: "credential" } });
      await db.session.deleteMany({ where: { userId: user.id } });
      delete credentials.accounts[persona.key];
    } else if (!user) {
      const password = newPassword();
      await auth.api.signUpEmail({ body: { name: persona.name, email: persona.email, password } });
      user = await db.user.findUniqueOrThrow({ where: { email: persona.email } });
      await db.session.deleteMany({ where: { userId: user.id } }); // Sign-up opens a session nobody uses.
      credentials.accounts[persona.key] = { email: persona.email, password };
      summary.created++;
    } else if (resetPasswords) {
      const password = newPassword();
      const updated = await db.account.updateMany({ where: { userId: user.id, providerId: "credential" }, data: { password: await hashPassword(password) } });
      if (!updated.count) throw new Error(`${persona.key} has no password account to reset.`);
      await db.session.deleteMany({ where: { userId: user.id } });
      credentials.accounts[persona.key] = { email: persona.email, password };
      summary.passwordsReset++;
    } else if (credentials.accounts[persona.key]?.email !== persona.email) summary.unknownPasswords.push(persona.key);
    if (user.name !== persona.name) await db.user.update({ where: { id: user.id }, data: { name: persona.name } });

    const userId = user.id;
    await db.$transaction(async (tx) => {
      const wantedRoles = persona.memberships.map((m) => m.role);
      for (const m of persona.memberships) {
        const existing = await tx.membership.findUnique({ where: { userId_institutionId_role: { userId, institutionId, role: m.role } }, include: { profile: true, grants: true } });
        const wantedGrants = m.grants.map((g) => `${g.capability}:${g.departmentId ?? "*"}`).sort();
        const currentGrants = existing?.grants.map((g) => `${g.capability}:${g.departmentId ?? "*"}`).sort() ?? [];
        const profile = { universityNumber: m.universityNumber, title: m.title, departmentId: m.departmentId, cohortId: m.cohortId ?? null };
        const changed = !existing || existing.status !== m.status || JSON.stringify(wantedGrants) !== JSON.stringify(currentGrants)
          || !existing.profile || Object.entries(profile).some(([k, v]) => existing.profile![k as keyof typeof profile] !== v);
        if (!changed) continue;
        const membership = existing
          ? await tx.membership.update({ where: { id: existing.id }, data: { status: m.status, revision: { increment: 1 } } })
          : await tx.membership.create({ data: { userId, institutionId, role: m.role, status: m.status } });
        await tx.universityProfile.upsert({ where: { membershipId: membership.id }, create: { membershipId: membership.id, institutionId, ...profile }, update: profile });
        await tx.capabilityGrant.deleteMany({ where: { membershipId: membership.id } });
        if (m.grants.length) await tx.capabilityGrant.createMany({ data: m.grants.map((g) => ({ membershipId: membership.id, institutionId, ...g })) });
        await tx.accessAudit.create({ data: { actorId: "local-provisioning", membershipId: membership.id, action: existing ? "membership.updated" : "membership.provisioned", detail: { role: m.role, status: m.status, grants: wantedGrants } } });
        summary.membershipsChanged++;
      }
      const stale = await tx.membership.findMany({ where: { userId, institutionId, role: { notIn: wantedRoles }, status: { not: "revoked" } } });
      for (const s of stale) {
        await tx.membership.update({ where: { id: s.id }, data: { status: "revoked", revision: { increment: 1 } } });
        await tx.accessAudit.create({ data: { actorId: "local-provisioning", membershipId: s.id, action: "membership.revoked", detail: { role: s.role } } });
        summary.membershipsChanged++;
      }
    });
  }
  fs.mkdirSync(path.dirname(credentialsPath), { recursive: true });
  fs.writeFileSync(credentialsPath, JSON.stringify(credentials, null, 2) + "\n", { mode: 0o600 });
  console.log(`Provisioned ${fixture.personas.length} example people${process.env.WEBMORPH_E2E === "1" ? "" : " (only Aarav, Ananya and Kabir can sign in)"}: ${summary.created} accounts created, ${summary.passwordsReset} passwords reset, ${summary.membershipsChanged} memberships changed.`);
  console.log(`Local sign-in details are in ${path.relative(process.cwd(), credentialsPath)} (git-ignored). Passwords are not printed.`);
  if (summary.unknownPasswords.length) console.log(`No stored password for: ${summary.unknownPasswords.join(", ")}. Run with --reset-passwords to issue new ones.`);
  await db.$disconnect();
}
main().catch(async (error: unknown) => {
  console.error(error instanceof Error ? error.message : "Provisioning failed.");
  process.exitCode = 1;
  await getDatabase().$disconnect().catch(() => undefined);
});
