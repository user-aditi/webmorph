import { z } from "zod";
export const countsSchema=z.strictObject({
  attended:z.number().int().min(0).max(1000000),
  held:z.number().int().min(0).max(1000000),
  targetBasisPoints:z.number().int().min(1).max(10000),
  futureClasses:z.number().int().min(0).max(1000000).nullable(),
}).refine((value)=>value.attended<=value.held,"Attended cannot exceed held");
export const attendanceCreateSchema=z.strictObject({
  courseId:z.string().min(1).max(100),attended:z.number().int().min(0).max(1000000),held:z.number().int().min(0).max(1000000),
  targetBasisPoints:z.number().int().min(1).max(10000),futureClasses:z.number().int().min(0).max(1000000).nullable(),
  revision:z.literal(0),
}).refine((value)=>value.attended<=value.held,"Attended cannot exceed held");
export const attendancePatchSchema=z.strictObject({
  attended:z.number().int().min(0).max(1000000),held:z.number().int().min(0).max(1000000),
  targetBasisPoints:z.number().int().min(1).max(10000),futureClasses:z.number().int().min(0).max(1000000).nullable(),
  revision:z.number().int().min(1).max(2147483646),
}).refine((value)=>value.attended<=value.held,"Attended cannot exceed held");
export const revisionSchema=z.strictObject({revision:z.number().int().min(1).max(2147483646)});
export type Counts=z.infer<typeof countsSchema>;
export function parseTargetPercent(text:string) {
  if(!/^\d{1,3}(\.\d{1,2})?$/.test(text)) throw new Error("Use a target from 0.01 to 100 with at most two decimal places.");
  const [whole,fraction=""]=text.split(".");
  const value=Number(whole)*100+Number(fraction.padEnd(2,"0"));
  return z.number().int().min(1).max(10000).parse(value);
}
