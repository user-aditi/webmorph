import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { getAuthOrigin } from "./auth";
export class HttpError extends Error {
  constructor(public code: string, public status: number) { super(code); }
}
export function json(data: unknown, status = 200) {
  return Response.json({ requestId: randomUUID(), data }, {
    status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
// Prisma: P2002 unique clash, P2034 serialization failure. Both mean a concurrent change; the client reloads and retries.
const concurrentWrite = (error: unknown) => typeof error === "object" && error !== null && "code" in error && (error.code === "P2002" || error.code === "P2034");
export function errorResponse(error: unknown) {
  const requestId=randomUUID();
  if (concurrentWrite(error)) error = new HttpError("CONFLICT", 409);
  const code = error instanceof HttpError ? error.code : error instanceof ZodError ? "INVALID_INPUT" : "DATA_UNAVAILABLE";
  const status = error instanceof HttpError ? error.status : error instanceof ZodError ? 400 : 503;
  if(status===503) {
    const field=(value:unknown,key:string):unknown=>typeof value==="object" && value!==null && key in value ? (value as Record<string,unknown>)[key]:undefined;
    const token=(value:unknown)=>typeof value==="string" && /^[A-Za-z0-9_]{1,64}$/.test(value) ? value:undefined;
    const adapterCause=field(field(field(error,"meta"),"driverAdapterError"),"cause");
    console.error(JSON.stringify({event:"request.unavailable",requestId,internalCode:token(field(error,"code")),kind:token(field(adapterCause,"kind")),sqlState:token(field(adapterCause,"originalCode"))}));
  }
  // Validation problems are messages about the submitted content only; they are safe to return to its editor.
  const problems = error instanceof HttpError && "problems" in error && Array.isArray(error.problems) ? error.problems.slice(0, 20) : undefined;
  return Response.json({ requestId, error: problems ? { code, problems } : { code } }, {
    status, headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
}
export function requireOrigin(request: Request) {
  if (request.headers.get("origin") !== getAuthOrigin() || request.headers.get("sec-fetch-site") === "cross-site")
    throw new HttpError("FORBIDDEN", 403);
}
export async function readJson(request: Request): Promise<unknown> {
  if (request.headers.get("content-type")?.split(";")[0].trim() !== "application/json")
    throw new HttpError("INVALID_INPUT", 400);
  const reader = request.body?.getReader();
  if (!reader) throw new HttpError("INVALID_INPUT", 400);
  let length = 0;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (length > 16384) { await reader.cancel(); throw new HttpError("PAYLOAD_TOO_LARGE", 413); }
      chunks.push(value);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8"));
  } catch (error) {
    if (error instanceof HttpError) throw error;
    throw new HttpError("INVALID_INPUT", 400);
  } finally { reader.releaseLock(); }
}
