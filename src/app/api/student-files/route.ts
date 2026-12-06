import {requireUniversityRole} from "../../../services/university-access";
import {requireOrigin,HttpError,json,errorResponse} from "../../../services/http";
import {studentTransaction,fileMetadata} from "../../../domain/student-work";
import {maxUploadBytes,validateStudentFile} from "../../../contracts/student-work";
import {bustSnapshot} from "../../../morph/server/snapshot";
export async function POST(request:Request){try{
 requireOrigin(request);const access=await requireUniversityRole(request.headers,"student");
 if(!request.headers.get("content-type")?.startsWith("multipart/form-data;"))throw new HttpError("INVALID_INPUT",400);
 const reader=request.body?.getReader();if(!reader)throw new HttpError("INVALID_INPUT",400);let size=0;const chunks:Uint8Array[]=[];
 try{for(;;){const {done,value}=await reader.read();if(done)break;size+=value.length;if(size>maxUploadBytes+65536){await reader.cancel();throw new HttpError("PAYLOAD_TOO_LARGE",413);}chunks.push(value);}}finally{reader.releaseLock();}
 let form:FormData;try{form=await new Request(request.url,{method:"POST",headers:{"content-type":request.headers.get("content-type")!},body:Buffer.concat(chunks)}).formData();}catch{throw new HttpError("INVALID_INPUT",400);}
 if([...form.keys()].some(k=>!["file","kind","recordKey","revision"].includes(k)))throw new HttpError("INVALID_INPUT",400);
 const file=form.get("file"),kind=String(form.get("kind")),key=String(form.get("recordKey")),revision=Number(form.get("revision"));
 if(!(file instanceof File)||!["resume","assignment"].includes(kind)||!key||key.length>200||!Number.isInteger(revision)||revision<0)throw new HttpError("INVALID_INPUT",400);
 const bytes=new Uint8Array(await file.arrayBuffer());let meta;try{meta=validateStudentFile(file.name,bytes);}catch{throw new HttpError("INVALID_FILE",400);}
 const saved=await studentTransaction(access,async(tx,member)=>{
  if(kind==="resume"&&key!=="profile")throw new HttpError("INVALID_INPUT",400);
  if(kind==="assignment"){
   const assignment=await tx.studentAssignment.findFirst({where:{id:key,offering:{institutionId:access.active!.institutionId,status:"active",enrollments:{some:{studentMembershipId:member}}}}});
   if(!assignment)throw new HttpError("NOT_FOUND",404);
  }
  const data={...meta,size:bytes.length,bytes};
  if(revision===0)return tx.studentFile.create({data:{studentMembershipId:member,kind,recordKey:key,...data},select:fileMetadata});
  const changed=await tx.studentFile.updateMany({where:{studentMembershipId:member,kind,recordKey:key,revision},data:{...data,revision:{increment:1}}});
  if(changed.count!==1)throw new HttpError("VERSION_CONFLICT",409);return tx.studentFile.findUnique({where:{studentMembershipId_kind_recordKey:{studentMembershipId:member,kind,recordKey:key}},select:fileMetadata});
 });
 await bustSnapshot(access.user.id);return json(saved);
}catch(e){return errorResponse(e);}}
