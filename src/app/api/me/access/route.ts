import { readUniversityAccess,accessSummary,switchMembership } from "../../../../services/university-access";
import { switchMembershipSchema } from "../../../../contracts/access";
import { json,errorResponse,requireOrigin,readJson } from "../../../../services/http";
export const dynamic="force-dynamic";
export async function GET(request:Request){try{return json(accessSummary(await readUniversityAccess(request.headers)));}catch(e){return errorResponse(e);}}
export async function POST(request:Request){try{requireOrigin(request);const value=switchMembershipSchema.parse(await readJson(request));return json(await switchMembership(request.headers,value.membershipId));}catch(e){return errorResponse(e);}}
