// Public bibliography only. Course reading references do not establish library holdings or loan availability.
import { createHash } from "node:crypto";
import { z } from "zod";
const bookSchema=z.strictObject({title:z.string().min(3).max(160),authors:z.string().min(3).max(200),publisher:z.string().min(2).max(80)});
export type ReadingCourse={code:string;title:string;department:{id:string;name:string};textbooks:unknown};
export type ReadingBook=z.infer<typeof bookSchema> & {id:string;courses:Omit<ReadingCourse,"textbooks">[]};
const normalize=(s:string)=>s.normalize("NFKC").replace(/\s+/g," ").trim().toLowerCase();
export function buildReadingCatalogue(courses:ReadingCourse[]) {
  const books=new Map<string,ReadingBook>();
  for(const course of courses) for(const book of z.array(bookSchema).max(3).parse(course.textbooks)) {
    const key=JSON.stringify([book.title,book.authors,book.publisher].map(normalize));
    const row=books.get(key) ?? {...book,id:createHash("sha256").update(key).digest("hex"),courses:[]};
    if(!row.courses.some(c=>c.code===course.code))row.courses.push({code:course.code,title:course.title,department:course.department});
    books.set(key,row);
  }
  return [...books.values()].map(book=>({...book,courses:book.courses.sort((a,b)=>a.code.localeCompare(b.code))})).sort((a,b)=>a.title.localeCompare(b.title)||a.authors.localeCompare(b.authors)||a.publisher.localeCompare(b.publisher));
}
export function filterReadingCatalogue(books:ReadingBook[],departments:{id:string;name:string}[],input:{q?:string;department?:string;page?:number},pageSize=20) {
  const q=(input.q ?? "").replace(/\s+/g," ").trim().slice(0,80);
  const department=departments.find(d=>input.department && d.id==="wmu-"+input.department) ?? null;
  const unknownDepartment=Boolean(input.department) && !department;
  const matches=books.filter(book=>!unknownDepartment && (!department || book.courses.some(c=>c.department.id===department.id)))
    .map(book=>({...book,courses:book.courses.filter(c=>!department || c.department.id===department.id)}))
    .filter(book=>[book.title,book.authors,book.publisher,...book.courses.flatMap(c=>[c.code,c.title])].some(s=>normalize(s).includes(normalize(q))));
  const pages=Math.max(1,Math.ceil(matches.length/pageSize));
  const page=Number.isFinite(input.page) ? Math.min(pages,Math.max(1,Math.floor(input.page!))):1;
  return {q,department,unknownDepartment,total:matches.length,page,pages,items:matches.slice((page-1)*pageSize,page*pageSize)};
}
