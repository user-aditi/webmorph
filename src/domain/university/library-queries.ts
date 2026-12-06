import { cache } from "react";
import { getDatabase } from "../../services/database";
import { publicInstitutionId } from "./public-queries";
import { buildReadingCatalogue,filterReadingCatalogue } from "./reading-catalogue";
export const getReadingCatalogue=cache(async()=>{
  const db=getDatabase();
  const [courses,departments]=await Promise.all([
    db.courseDefinition.findMany({where:{institutionId:publicInstitutionId,status:"active"},take:1001,orderBy:{code:"asc"},select:{code:true,title:true,textbooks:true,department:{select:{id:true,name:true}}}}),
    db.department.findMany({where:{institutionId:publicInstitutionId},orderBy:{name:"asc"},select:{id:true,name:true}}),
  ]);
  if(courses.length>1000)throw new Error("Reading catalogue exceeds the supported context size.");
  return {books:buildReadingCatalogue(courses),departments,courseCount:courses.filter(c=>Array.isArray(c.textbooks) && c.textbooks.length>0).length};
});
export async function searchReadingCatalogue(input:{q?:string;department?:string;page?:number}) {
  const data=await getReadingCatalogue();
  return {...filterReadingCatalogue(data.books,data.departments,input),departments:data.departments,bookCount:data.books.length,courseCount:data.courseCount};
}
