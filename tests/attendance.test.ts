import { describe,it,expect } from "vitest";
import { calculateAttendance } from "../src/domain/attendance-calculator";
import { countsSchema,parseTargetPercent } from "../src/contracts/attendance";
const calculate=(attended:number,held:number,targetBasisPoints=7500,futureClasses:number|null=null)=>calculateAttendance({attended,held,targetBasisPoints,futureClasses});
describe("exact attendance recovery",()=>{
  it("finds the minimum consecutive classes and checks a known remaining count",()=>{
    expect(calculate(20,30).needed).toBe(10);
    expect(calculate(20,30).feasibility).toBe("unknown");
    expect(calculate(20,30,7500,9).feasibility).toBe("not_feasible");
    expect(calculate(20,30,7500,10).feasibility).toBe("feasible");
    expect(calculate(24,30).needed).toBe(0);
  });
  it("handles undefined percentages and the 100% asymptote explicitly",()=>{
    expect(calculate(0,0)).toMatchObject({currentPercent:null,needed:1});
    expect(calculate(0,0,10000,0).feasibility).toBe("not_feasible");
    expect(calculate(0,0,10000,1).needed).toBe(1);
    expect(calculate(1,1,10000).needed).toBe(0);
    expect(calculate(1,2,10000)).toMatchObject({needed:null,feasibility:"impossible"});
  });
  it("meets the exact inequality and no smaller count can meet it",()=>{
    for(const held of [1,3,30,999999,1000000])
      for(const attended of [0,Math.floor(held/2),held])
        for(const target of [1,3333,6667,7500,9999]) {
          const needed=calculate(attended,held,target).needed!;
          const meets=(extra:number)=>BigInt(attended+extra)*10000n>=BigInt(target)*BigInt(held+extra);
          expect(meets(needed)).toBe(true);
          if(needed>0)expect(meets(needed-1)).toBe(false);
        }
    expect(calculate(0,1000000,9999).needed).toBe(9999000000);
  });
  it("parses target decimals without rounded decisions and rejects invalid input",()=>{
    expect(parseTargetPercent("66.67")).toBe(6667);
    expect(parseTargetPercent("0.01")).toBe(1);
    for(const target of ["0","100.01","75.001","1e2","NaN","-1"])expect(()=>parseTargetPercent(target)).toThrow();
    for(const pair of [[2,1],[-1,1],[1.5,2],[0,1000001]])expect(()=>calculate(pair[0],pair[1])).toThrow();
    expect(countsSchema.safeParse({attended:0,held:0,targetBasisPoints:7500,futureClasses:null,ownerId:"forged"}).success).toBe(false);
  });
});
