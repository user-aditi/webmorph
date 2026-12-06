import { describe,it,expect } from "vitest";
import { buildReadingCatalogue,filterReadingCatalogue,type ReadingCourse } from "../src/domain/university/reading-catalogue";
const departments=[{id:"wmu-cse",name:"Computer Science"},{id:"wmu-mgmt",name:"Management"}];
const book={title:"Introduction to Algorithms",authors:"Thomas H. Cormen and others",publisher:"MIT Press"};
const courses:ReadingCourse[]=[
  {code:"CS2101",title:"Data Structures",department:departments[0],textbooks:[book]},
  {code:"CS3101",title:"Algorithm Design",department:departments[0],textbooks:[{...book,title:"  introduction  to Algorithms "}]},
  {code:"MB2101",title:"Decision Models",department:departments[1],textbooks:[{title:"Decision Analysis",authors:"A. Author",publisher:"Academic Press"}]},
];
describe("public course reading catalogue",()=>{
  it("deduplicates exact bibliographic identity and preserves every related course",()=>{
    const values=buildReadingCatalogue([...courses,courses[0]]);
    expect(values).toHaveLength(2);
    const algorithms=values.find(b=>b.title===book.title)!;
    expect(algorithms.courses.map(c=>c.code)).toEqual(["CS2101","CS3101"]);
    expect(buildReadingCatalogue([...courses].reverse()).map(b=>b.id).sort()).toEqual(values.map(b=>b.id).sort());
    expect(Object.keys(algorithms).sort()).toEqual(["authors","courses","id","publisher","title"]);
  });
  it("does not merge different authors or publishers and rejects malformed reading records",()=>{
    const alternatives={...courses[0],textbooks:[book,{...book,authors:"Different Author"},{...book,publisher:"Different Publisher"}]};
    expect(buildReadingCatalogue([alternatives])).toHaveLength(3);
    for(const textbooks of [null,[{...book,title:""}],[{...book,accountId:"private"}]])expect(()=>buildReadingCatalogue([{...courses[0],textbooks}])).toThrow();
    expect(buildReadingCatalogue([{...courses[0],textbooks:[]}])).toEqual([]);
  });
  it("searches titles, authors, publishers and courses without regex or wildcard expansion",()=>{
    const values=buildReadingCatalogue(courses);
    for(const q of [" algorithms ","CORMEN","mit press","cs2101","Data Structures"])expect(filterReadingCatalogue(values,departments,{q}).total,q).toBe(1);
    for(const q of ["%",".*","<script>","no matching reading"])expect(filterReadingCatalogue(values,departments,{q}).total,q).toBe(0);
  });
  it("keeps department references scoped and explains unknown department filters",()=>{
    const shared=[...courses,{...courses[0],code:"MB3101",department:departments[1]}];
    const result=filterReadingCatalogue(buildReadingCatalogue(shared),departments,{department:"mgmt",q:"algorithms"});
    expect(result.items[0].courses.map(c=>c.code)).toEqual(["MB3101"]);
    expect(filterReadingCatalogue(buildReadingCatalogue(courses),departments,{department:"missing"})).toMatchObject({unknownDepartment:true,total:0,items:[]});
  });
  it("bounds query length and clamps invalid or out-of-range pages",()=>{
    const values=buildReadingCatalogue(courses);
    expect(filterReadingCatalogue(values,departments,{page:500},1)).toMatchObject({page:2,pages:2,total:2});
    for(const page of [-5,NaN,Infinity])expect(filterReadingCatalogue(values,departments,{page},1).page).toBe(1);
    expect(filterReadingCatalogue(values,departments,{q:"x".repeat(100)}).q).toHaveLength(80);
    expect(filterReadingCatalogue([],departments,{})).toMatchObject({total:0,page:1,pages:1,items:[]});
  });
});
