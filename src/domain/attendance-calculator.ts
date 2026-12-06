import { countsSchema } from "../contracts/attendance";
export function calculateAttendance(input:unknown) {
  const value=countsSchema.parse(input);
  const {attended,held,targetBasisPoints,futureClasses}=value;
  const A=BigInt(attended),H=BigInt(held),p=BigInt(targetBasisPoints),q=10000n;
  let needed:number|null;
  if(held===0) needed=1;
  else if(targetBasisPoints===10000) needed=attended===held ? 0:null;
  else {
    const numerator=p*H-q*A,denominator=q-p;
    needed=numerator<=0n ? 0:Number((numerator+denominator-1n)/denominator);
  }
  return {
    ...value,currentPercent:held===0 ? null:attended*100/held,
    needed,status:needed===null ? "not_reachable" as const:needed===0 ? "target_met" as const:"needs_classes" as const,
    feasibility:needed===null ? "impossible" as const:needed===0 ? "feasible" as const:futureClasses===null ? "unknown" as const:needed<=futureClasses ? "feasible" as const:"not_feasible" as const,
    basis:"Consecutive fully attended, equally counted classes; personal target, not an official decision.",
  };
}
