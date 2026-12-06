import {portalActionSchema} from "../../../../contracts/portal-work";
import {executePortalAction} from "../../../../domain/portal-work";
import {requireUniversityRole} from "../../../../services/university-access";
import {errorResponse,json,readJson,requireOrigin,HttpError} from "../../../../services/http";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  try{requireOrigin(request);const access=await requireUniversityRole(request.headers,"student");const input=portalActionSchema.parse(await readJson(request));if(!["request.create","request.reply","request.transition"].includes(input.action))throw new HttpError("FORBIDDEN",403);return json(await executePortalAction(access,input));}catch(error){return errorResponse(error);}
}
