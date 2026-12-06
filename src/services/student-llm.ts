import {z} from "zod";
import {createHash} from "node:crypto";
import {dayWindow,minuteWindow,reserveWindows} from "./rate-windows";
import {getAuthOrigin} from "./auth";
import { academicToday } from "./clock";

export class IntentProviderError extends Error {constructor(public category:"configuration"|"budget"|"busy"|"timeout"|"provider"|"invalid",public status?:number){super(category);}}
export function studentLlmConfig(){
 const enabled=process.env.LLM_ENABLED==="true",provider=process.env.LLM_PROVIDER?.trim()||"groq",model=process.env.LLM_MODEL?.trim()||"openai/gpt-oss-20b";
 // LLM_API_KEY plus optional LLM_API_KEYS (comma separated). Keys are used in turn and skipped while rejected or rate-limited.
 const keys=[...new Set([process.env.LLM_API_KEY??"",...(process.env.LLM_API_KEYS??"").split(",")].map(k=>k.trim()).filter(Boolean))].slice(0,8);
 const valid=provider==="groq"&&["openai/gpt-oss-20b","openai/gpt-oss-120b"].includes(model);
 return {enabled,ready:enabled&&valid&&keys.length>0,model,key:keys[0]??"",keys,provider};
}

// Per-process key health. A key is identified by a short hash, never stored or logged in clear.
const keyId=(key:string)=>createHash("sha256").update(key).digest("hex").slice(0,12);
const coolingUntil=new Map<string,number>();
let nextKey=0;
/** How many configured keys can be tried now; for status displays (no key material). */
export function llmKeyHealth(now=Date.now()){const {keys}=studentLlmConfig();return {configured:keys.length,available:keys.filter(k=>(coolingUntil.get(keyId(k))??0)<=now).length};}
export function resetLlmKeyHealth(){coolingUntil.clear();nextKey=0;}
/** Rejected keys (expired or revoked) rest for an hour, rate-limited ones for Retry-After (default a minute), failing ones briefly. */
function coolFor(status:number|undefined,retryAfter:string|null){if(status===401||status===403)return 3600000;if(status===429){const s=Number(retryAfter);return (Number.isFinite(s)&&s>0?Math.min(s,600):60)*1000;}return 30000;}
const boundedNumber=(name:string,fallback:number,max:number)=>{const raw=process.env[name];if(!raw)return fallback;const n=Number(raw);if(!Number.isInteger(n)||n<1||n>max)throw new IntentProviderError("configuration");return n;};
export async function reserveStudentLlmBudget(now=Date.now()){
 const origin=getAuthOrigin();
 // Site-wide provider budget; a failed daily reservation rolls back the minute reservation too (services/rate-windows).
 const ok=await reserveWindows([{key:`student-llm:minute:${origin}`,window:minuteWindow(now),limit:boundedNumber("LLM_REQUESTS_PER_MINUTE",8,30)},{key:`student-llm:day:${origin}`,window:dayWindow(now),limit:boundedNumber("LLM_REQUESTS_PER_DAY",100,1000)}]);
 if(!ok)throw new IntentProviderError("budget");
}
function providerSchema(schema:z.ZodType){const raw=z.toJSONSchema(schema,{target:"draft-7"});delete raw.$schema;return raw;}
async function boundedResponse(response:Response,signal:AbortSignal){const reader=response.body?.getReader();if(!reader)throw new IntentProviderError("invalid");const chunks:Uint8Array[]=[];let length=0;try{while(true){if(signal.aborted)throw new IntentProviderError("timeout");const {done,value}=await reader.read();if(done)break;length+=value.length;if(length>65536){await reader.cancel();throw new IntentProviderError("invalid");}chunks.push(value);}return JSON.parse(Buffer.concat(chunks).toString("utf8"));}finally{reader.releaseLock();}}
let inFlight=0;
export async function callStudentJson<T>(schema:z.ZodType<T>,system:string,query:string,prior:unknown,signal?:AbortSignal,tokenLimit=2000,timeoutMs=10000,schemaName="student_intent"){
 const config=studentLlmConfig();if(!config.ready)throw new IntentProviderError("configuration");if(inFlight>=2)throw new IntentProviderError("busy");inFlight++;
 const controller=new AbortController(),abort=()=>controller.abort();signal?.addEventListener("abort",abort,{once:true});if(signal?.aborted)controller.abort();const timeout=setTimeout(abort,timeoutMs);
 try{
  await reserveStudentLlmBudget();if(controller.signal.aborted)throw new IntentProviderError("timeout");
  const payload=JSON.stringify({model:config.model,messages:[{role:"system",content:system},{role:"user",content:JSON.stringify({request:query,prior,today:academicToday()})}],response_format:{type:"json_schema",json_schema:{name:schemaName,strict:true,schema:providerSchema(schema)}},max_completion_tokens:tokenLimit,reasoning_effort:"low"});
  // Try healthy keys in turn, starting after the last one used. A key that is rejected, rate-limited or failing
  // rests and the next key is tried within the same deadline; a bad request (other 4xx) is not retried.
  const now=Date.now(),start=nextKey++%config.keys.length;
  const order=config.keys.map((_,i)=>config.keys[(start+i)%config.keys.length]).filter(k=>(coolingUntil.get(keyId(k))??0)<=now);
  if(!order.length)throw new IntentProviderError("provider",429);
  let response:Response|null=null,lastStatus:number|undefined;
  for(const key of order){
   try{response=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",signal:controller.signal,headers:{Authorization:`Bearer ${key}`,"Content-Type":"application/json"},body:payload});}
   catch(error){if(controller.signal.aborted)throw error;coolingUntil.set(keyId(key),Date.now()+coolFor(undefined,null));response=null;continue;}
   if(response.ok){coolingUntil.delete(keyId(key));break;}
   lastStatus=response.status;const retryAfter=response.headers.get("retry-after");await response.body?.cancel();response=null;
   if(lastStatus===401||lastStatus===403||lastStatus===429||lastStatus>=500){coolingUntil.set(keyId(key),Date.now()+coolFor(lastStatus,retryAfter));continue;}
   // Any other 4xx is about this request (for example a reply that failed the strict JSON schema), not an outage:
   // report it as invalid so it never trips the breaker.
   throw new IntentProviderError("invalid",lastStatus);
  }
  if(!response)throw new IntentProviderError("provider",lastStatus);
  const body=await boundedResponse(response,controller.signal),choice=body?.choices?.[0];
  if(choice?.finish_reason!=="stop"||choice?.message?.refusal||choice?.message?.tool_calls||typeof choice?.message?.content!=="string"||choice.message.content.length>12000)throw new IntentProviderError("invalid");
  return schema.parse(JSON.parse(choice.message.content));
 }catch(error){if(controller.signal.aborted)throw new IntentProviderError("timeout");if(error instanceof IntentProviderError)throw error;throw new IntentProviderError(error instanceof z.ZodError||error instanceof SyntaxError?"invalid":"provider");}
 finally{clearTimeout(timeout);signal?.removeEventListener("abort",abort);inFlight--;}
}

