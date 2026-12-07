import {beforeEach,describe,expect,it,vi} from "vitest";
const state=vi.hoisted(()=>({status:"on" as "on"|"offline"|"off",down:0,up:0,calls:0,fail:false}));
vi.mock("../src/services/redis", async () => ({ withRedis: (await import("./fixtures/memory-redis")).memoryRedis.withRedis }));
vi.mock("../src/services/ai-quota",()=>({reserveAiQuota:async()=>true}));
vi.mock("../src/services/student-llm",()=>({studentLlmConfig:()=>({ready:true}),IntentProviderError:class extends Error{constructor(public category:string){super(category);}}}));
vi.mock("../src/morph/server/ai-status",()=>({aiStatus:async()=>state.status,markAiDown:async()=>{state.down++;},markAiUp:async()=>{state.up++;}}));
vi.mock("../src/morph/server/llm",async()=>{
 const {IntentProviderError}=await import("../src/services/student-llm");
 return {interpretWithModel:async()=>{state.calls++;if(state.fail)throw new IntentProviderError("timeout");return {status:"supported",intents:["fees"],subjectQuery:null,targetBasisPoints:7500,horizon:"month",skipTomorrow:false,density:"comfortable",textScale:"normal",contrast:false,urgent:false,hide:[],only:[]};}};
});
import {resolveIntent} from "../src/morph/server/resolve";
import { memoryRedis } from "./fixtures/memory-redis";
const run=(query:string)=>resolveIntent({query,prior:null,userId:"u1",enrolled:[]});
// A request the rules cannot place, so the model would normally be consulted.
const vague="sort out the money stuff thing";

describe("AI circuit breaker in resolveIntent",()=>{
 beforeEach(()=>{memoryRedis.store.clear();Object.assign(state,{status:"on",down:0,up:0,calls:0,fail:false});});
 it("uses the model when it is on, and records it as healthy",async()=>{
  const r=await run(vague);
  expect(state.calls).toBe(1);expect(state.up).toBe(1);expect(r.source).toBe("model");expect(r.slots.intents).toEqual(["fees"]);
 });
 it("trips the breaker on a timeout and still answers from the rules",async()=>{
  state.fail=true;
  const r=await run(vague);
  expect(state.down).toBe(1);expect(r.status).not.toBe("unsupported");expect(r.notes.join(" ")).toMatch(/unavailable/);
 });
 it("skips the model entirely while the breaker is open",async()=>{
  state.status="offline";
  const r=await run(vague);
  expect(state.calls).toBe(0);expect(r.source).toBe("rules");expect(r.notes).toContain("AI offline — local rules answered.");
 });
});
