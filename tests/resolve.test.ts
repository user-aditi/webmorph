import {beforeEach,describe,expect,it,vi} from "vitest";
const model=vi.hoisted(()=>({next:null as unknown}));
vi.mock("../src/services/redis", async () => ({ withRedis: (await import("./fixtures/memory-redis")).memoryRedis.withRedis }));
vi.mock("../src/services/student-llm",()=>({studentLlmConfig:()=>({ready:true}),IntentProviderError:class extends Error{category="other";}}));
vi.mock("../src/morph/server/llm",()=>({interpretWithModel:async()=>model.next}));
vi.mock("../src/services/ai-quota",()=>({reserveAiQuota:async()=>true}));
import {resolveIntent} from "../src/morph/server/resolve";
import { memoryRedis } from "./fixtures/memory-redis";
import {detect} from "../src/morph/detect";
const enrolled=[{code:"CS2101",title:"Data Structures and Algorithms"},{code:"CS2102",title:"Computer Organization and Architecture"}];
const clarify={status:"clarify",intents:[],subjectQuery:null,targetBasisPoints:7500,horizon:"week",skipTomorrow:false,density:"comfortable",textScale:"normal",contrast:false,urgent:false,hide:[],only:[]};
const run=(query:string)=>resolveIntent({query,prior:null,userId:"u1",enrolled});
describe("resolveIntent",()=>{
 beforeEach(()=>{memoryRedis.store.clear();model.next=clarify;});
 it("keeps a recognised enrolled subject when the model is unsure",async()=>{
  const r=await run("who is my faculty for data structures");
  expect(r.status).toBe("supported");expect(r.slots.subject).toBe("CS2101");expect(r.slots.intents).toEqual(["subject_focus"]);
 });
 it("sends an out-of-scope request to the honest answer page",async()=>{
  model.next={...clarify,status:"unsupported"};
  const r=await run("write me c++ code");
  expect(r.slots.intents).toEqual(["question"]);expect(r.confidence).toBeLessThan(0.85);
 });
 it("treats presentation-only words as a restyled day view without the model",async()=>{
  const r=await run("show everything urgent in large text");
  expect(r.slots.intents).toEqual(["today"]);expect(r.slots.urgent).toBe(true);expect(r.slots.textScale).toBe("large");expect(r.source).toBe("rules");
 });
});
describe("detect lexicon additions",()=>{
 it.each([
  ["how did I do in the mid sem","performance"],["when is my next class","today"],["I'm stressed about everything due this week","week_plan"],
  ["apply for leave for 3 days medical","request_status"],["show me my timetable for tomorrow","today"],
 ])("%s → %s",(q,intent)=>{expect(detect(q).slots.intents[0]).toBe(intent);});
 it("keeps tomorrow as the horizon for a timetable request",()=>{expect(detect("show me my timetable for tomorrow").slots.horizon).toBe("tomorrow");});
});
