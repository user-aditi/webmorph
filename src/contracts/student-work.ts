import {z} from "zod";
export const applicationStatuses=["planned","applied","interview","offer","rejected","withdrawn"] as const;
const text=(max:number)=>z.string().trim().min(1).max(max).refine(s=>!/[\u0000-\u001f]/.test(s));
export const studentWorkSchema=z.discriminatedUnion("action",[
 z.strictObject({action:z.literal("skills.save"),revision:z.number().int().nonnegative(),skills:z.array(text(50)).max(40).refine(a=>new Set(a.map(s=>s.toLowerCase())).size===a.length)}),
 z.strictObject({action:z.literal("application.create"),creationKey:z.uuid(),company:text(100),role:text(120),appliedOn:z.iso.date(),status:z.enum(applicationStatuses)}),
 z.strictObject({action:z.literal("application.update"),id:text(100),revision:z.number().int().positive(),status:z.enum(applicationStatuses),notes:z.string().trim().max(1500)}),
]);
export const marksSchema=z.array(z.strictObject({assessment:text(120),obtained:z.number().int().nonnegative().nullable(),maximum:z.number().int().positive()})).max(20).refine(rows=>rows.every(r=>r.obtained===null||r.obtained<=r.maximum));
export function feeState(amount:number,paid:number){if(!Number.isSafeInteger(amount)||!Number.isSafeInteger(paid)||amount<0||paid<0||paid>amount)throw new Error("Invalid fee record");return {balance:amount-paid,status:paid===amount?"Paid":paid===0?"Unpaid":"Part paid"};}
export const maxUploadBytes=5*1024*1024;
export function validateStudentFile(name:string,bytes:Uint8Array){
 if(!bytes.length||bytes.length>maxUploadBytes)throw new Error("Choose a PDF or DOCX up to 5 MB.");
 const safe=name.normalize("NFKC").replace(/[\/\\\u0000-\u001f"<>]/g,"_").slice(-120),data=Buffer.from(bytes);
 if(/\.pdf$/i.test(safe)&&data.subarray(0,5).toString()==="%PDF-")return {filename:safe,mime:"application/pdf"};
 if(/\.docx$/i.test(safe)&&data[0]===0x50&&data[1]===0x4b&&data.includes(Buffer.from("word/document.xml"))&&data.includes(Buffer.from("[Content_Types].xml")))return {filename:safe,mime:"application/vnd.openxmlformats-officedocument.wordprocessingml.document"};
 throw new Error("Choose a PDF or DOCX with matching file contents.");
}
