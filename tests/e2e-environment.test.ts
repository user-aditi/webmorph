import { describe,it,expect } from "vitest";
import { browserTestEnvironment,assertBrowserTestDatabase } from "../scripts/e2e-environment";
describe("browser test reset isolation",()=>{
  const development="postgresql://local:example@127.0.0.1:55432/webmorph";
  it("selects a separate database and credentials file without exposing credentials",()=>{
    const selected=browserTestEnvironment(development);
    expect(new URL(selected.databaseUrl).pathname).toBe("/webmorph_e2e");
    expect(selected.credentialsFile).toBe(".local/e2e-personas.json");
    expect(browserTestEnvironment(selected.databaseUrl)).toEqual(selected);
  });
  it("refuses reset of the developer database even when the marker is set",()=>{
    expect(()=>assertBrowserTestDatabase(development,"1")).toThrow("Reset refused");
    expect(()=>assertBrowserTestDatabase(browserTestEnvironment(development).databaseUrl,"0")).toThrow("Reset refused");
    expect(()=>assertBrowserTestDatabase(browserTestEnvironment(development).databaseUrl,"1")).not.toThrow();
  });
  it("rejects remote connections, unsupported protocols and unsafe database identifiers",()=>{
    for(const value of ["postgresql://example.com/webmorph","https://localhost/webmorph","postgresql://localhost/postgres%22%3BDROP","postgresql://localhost/"])expect(()=>browserTestEnvironment(value)).toThrow();
  });
});
