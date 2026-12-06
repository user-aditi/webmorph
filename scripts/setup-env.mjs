import { randomBytes } from "node:crypto";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
// Writes .env from .env.example so every variable name matches what the code reads (LLM_API_KEY, DEMO_DATE, …).
if (existsSync(".env")) {
  console.log("Existing .env preserved. No values printed.");
} else {
  const password = randomBytes(24).toString("hex");
  const secret = randomBytes(32).toString("base64url");
  const text = readFileSync(".env.example", "utf8")
    .replaceAll("REPLACE_WITH_RANDOM_LOCAL_PASSWORD", password)
    .replaceAll("REPLACE_WITH_RANDOM_LOCAL_SECRET", secret);
  writeFileSync(".env", text, { flag: "wx", mode: 0o600 });
  console.log("Created local .env with random development secrets. No values printed.");
}
