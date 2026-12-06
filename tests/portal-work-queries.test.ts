import {describe,it,expect,vi,beforeEach} from "vitest";
const db=vi.hoisted(()=>({portalOffering:{findMany:vi.fn()},portalWorkAudit:{findMany:vi.fn()},contentAudit:{findMany:vi.fn()}}));
vi.mock("../src/services/database",()=>({getDatabase:()=>db}));
import {recentWork,type WorkMember} from "../src/domain/portal-work-queries";
beforeEach(()=>{vi.clearAllMocks();db.portalOffering.findMany.mockResolvedValue([{id:"cse-group"}]);db.portalWorkAudit.findMany.mockResolvedValue([]);});
describe("academic activity scope",()=>{
  it("restricts administrator activity to offerings within their granted departments",async()=>{
    const member={id:"admin",institutionId:"wmu",role:"admin",grants:[{capability:"academic.setup",departmentId:"cse"}]} as WorkMember;
    await recentWork(member);
    expect(db.portalOffering.findMany).toHaveBeenCalledWith({where:{institutionId:"wmu",course:{departmentId:{in:["cse"]}}},select:{id:true}});
    expect(db.portalWorkAudit.findMany).toHaveBeenCalledWith(expect.objectContaining({where:{institutionId:"wmu",entity:"offering",entityId:{in:["cse-group"]},action:{startsWith:"offering."}}}));
    expect(db.contentAudit.findMany).not.toHaveBeenCalled();
  });
  it("denies academic activity before querying records without the capability",async()=>{
    await expect(recentWork({id:"admin",institutionId:"wmu",role:"admin",grants:[]} as unknown as WorkMember)).rejects.toMatchObject({status:403});
    expect(db.portalOffering.findMany).not.toHaveBeenCalled();expect(db.portalWorkAudit.findMany).not.toHaveBeenCalled();
  });
});
