// A dedicated database and credentials file keep browser-test resets away from developer work.
const loopback=new Set(["localhost","127.0.0.1","[::1]","::1"]);
export function browserTestEnvironment(databaseUrl:string) {
  const url=new URL(databaseUrl);
  if(!["postgres:","postgresql:"].includes(url.protocol) || !loopback.has(url.hostname))throw new Error("Browser tests require a loopback PostgreSQL database.");
  const name=decodeURIComponent(url.pathname.slice(1));
  if(!/^[a-z][a-z0-9_]{0,47}$/.test(name))throw new Error("Unsupported local database name for browser tests.");
  const databaseName=name.endsWith("_e2e") ? name:name+"_e2e";
  url.pathname="/"+databaseName;
  const admin=new URL(url);admin.pathname="/postgres";
  return {databaseUrl:url.toString(),adminUrl:admin.toString(),databaseName,credentialsFile:".local/e2e-personas.json"};
}
export function assertBrowserTestDatabase(databaseUrl:string,marker=process.env.WEBMORPH_E2E) {
  const selected=browserTestEnvironment(databaseUrl);
  if(marker!=="1" || new URL(databaseUrl).pathname!=="/"+selected.databaseName)throw new Error("Reset refused: use the isolated browser-test database and WEBMORPH_E2E=1.");
  return selected;
}
