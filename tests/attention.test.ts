import {describe,expect,it} from "vitest";
import {compose} from "../src/morph/compose";
import {detect} from "../src/morph/detect";
describe("open-ended requests follow the student's records",()=>{
 const week=detect("plan my week").slots;
 it("puts the most urgent step outside the plan first",()=>{
  const layout=compose(week,{standing:0.75,recovery:0.675,exam_countdown:0.45});
  expect(layout.steps[0]).toMatchObject({id:"standing",stage:"Needs attention"});
  expect(layout.steps.slice(1).map(s=>s.id)).toEqual(["timeline","next_classes","assignments","tasks"]);
 });
 it("leaves the plan unchanged when nothing is urgent, and for a stated task",()=>{
  expect(compose(week,{exam_countdown:0.45}).steps[0].id).toBe("timeline");
  expect(compose(detect("show my fees").slots,{standing:0.9}).steps.some(s=>s.id==="standing")).toBe(false);
 });
 it("respects hide and only",()=>{
  expect(compose({...week,hide:["standing"]},{standing:0.9}).steps.some(s=>s.id==="standing")).toBe(false);
 });
});
