import { describe, expect, it } from "vitest";
import manifest from "../ingestion/public-sources.json";
import { sourceManifestSchema } from "../src/contracts/source-manifest";
describe("public source manifest", () => {
  it("keeps an empty manifest explicitly unreviewed", () => {
    expect(sourceManifestSchema.safeParse(manifest).success).toBe(true);
    expect(sourceManifestSchema.safeParse({ ...manifest, status: "reviewed" }).success).toBe(false);
  });
  it("rejects invented approval without traceable required metadata", () => {
    expect(sourceManifestSchema.safeParse({ schemaVersion: 1, status: "reviewed",
      sources: [{ id: "source", verificationStatus: "approved" }] }).success).toBe(false);
  });
  it("rejects execution instructions outside the allowlisted fields", () => {
    expect(sourceManifestSchema.safeParse({ ...manifest, onPublish: "execute()" }).success).toBe(false);
  });
});
