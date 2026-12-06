import {beforeEach,describe,it,expect,vi} from "vitest";
import {createHash} from "node:crypto";
const {tx,db}=vi.hoisted(()=>{
  const tx={session:{findFirst:vi.fn()},membership:{findFirst:vi.fn(),findMany:vi.fn(),count:vi.fn()},portalCharge:{create:vi.fn(),findFirst:vi.fn(),updateMany:vi.fn()},portalWorkAudit:{findUnique:vi.fn(),create:vi.fn()},portalOffering:{findFirst:vi.fn()},portalCourseUpdate:{create:vi.fn()},portalRequest:{findFirst:vi.fn(),updateMany:vi.fn()},portalRequestMessage:{create:vi.fn()}};
  return {tx,db:{$transaction:vi.fn(async(fn:(client:typeof tx)=>Promise<unknown>)=>fn(tx))}};
});
vi.mock("../src/services/database",()=>({getDatabase:()=>db}));
import {executePortalAction} from "../src/domain/portal-work";
import type {UniversityAccess} from "../src/services/university-access";
import {portalActionSchema} from "../src/contracts/portal-work";
const actor={id:"staff",userId:"u",institutionId:"wmu",role:"staff",status:"active",grants:[{capability:"accounts.manage",departmentId:null}],profile:null};
const student={id:"student",profile:{departmentId:"cse"}};
const access={active:actor,user:{id:"u"},session:{id:"session",accessRevision:1}} as unknown as UniversityAccess;
const charge=portalActionSchema.parse({action:"charge.create",operationId:"dc293bb5-077a-4e78-9157-9791dcf10404",studentMembershipId:"student",label:"Laboratory charge",amountRupees:"499.95",dueOn:"2026-12-20"});
beforeEach(()=>{vi.clearAllMocks();tx.session.findFirst.mockResolvedValue({activeMembershipId:"staff"});tx.membership.findFirst.mockImplementation(async({where})=>where.id==="staff"?actor:student);tx.portalWorkAudit.findUnique.mockResolvedValue(null);tx.portalCharge.create.mockResolvedValue({id:"charge"});});
describe("role workspace transaction authorization",()=>{
  it("rechecks an ended session before any domain write",async()=>{tx.session.findFirst.mockResolvedValue(null);await expect(executePortalAction(access,charge)).rejects.toMatchObject({status:401});expect(tx.portalCharge.create).not.toHaveBeenCalled();expect(tx.portalWorkAudit.create).not.toHaveBeenCalled();});
  it("rejects a changed active role or revoked grant even if an earlier page allowed it",async()=>{
    tx.session.findFirst.mockResolvedValue({activeMembershipId:"another-role"});await expect(executePortalAction(access,charge)).rejects.toMatchObject({status:403});
    tx.session.findFirst.mockResolvedValue({activeMembershipId:"staff"});tx.membership.findFirst.mockImplementation(async({where})=>where.id==="staff"?{...actor,grants:[]}:student);await expect(executePortalAction(access,charge)).rejects.toMatchObject({status:403});expect(tx.portalCharge.create).not.toHaveBeenCalled();
  });
  it("replays the same confirmed operation without posting another charge and rejects changed payload reuse",async()=>{
    await executePortalAction(access,charge);expect(tx.portalCharge.create).toHaveBeenCalledWith({data:expect.objectContaining({amountPaise:49995})});
    const audit=tx.portalWorkAudit.create.mock.calls[0][0].data;expect(audit).not.toHaveProperty("details");
    expect(audit.inputHash).toBe(createHash("sha256").update(JSON.stringify(charge)).digest("hex"));tx.portalWorkAudit.findUnique.mockResolvedValue(audit);
    await expect(executePortalAction(access,charge)).resolves.toMatchObject({id:"charge",replayed:true});expect(tx.portalCharge.create).toHaveBeenCalledTimes(1);
    await expect(executePortalAction(access,{...charge,...(charge.action==="charge.create"?{amountRupees:"500.00"}:{})})).rejects.toMatchObject({status:409});expect(tx.portalCharge.create).toHaveBeenCalledTimes(1);
  });
  it("allows a student withdrawal after an old non-student session selection, rechecking only current student memberships",async()=>{
    const studentActor={...actor,id:"student",role:"student",grants:[]};
    const studentAccess={...access,active:studentActor} as unknown as UniversityAccess;
    tx.session.findFirst.mockResolvedValue({activeMembershipId:"retired-faculty"});
    tx.membership.findFirst.mockResolvedValue(studentActor);tx.membership.findMany.mockResolvedValue([{id:"student"}]);
    tx.portalRequest.findFirst.mockResolvedValue({id:"request",studentMembershipId:"student",departmentId:"cse",kind:"leave",status:"submitted"});tx.portalRequest.updateMany.mockResolvedValue({count:1});
    const input=portalActionSchema.parse({action:"request.transition",operationId:charge.operationId,id:"request",revision:1,status:"withdrawn",message:"I no longer need this request."});
    await expect(executePortalAction(studentAccess,input)).resolves.toMatchObject({entity:"request"});
    expect(tx.membership.findMany).toHaveBeenCalledWith({where:{userId:"u",status:"active",role:"student"},select:{id:true},take:50});
    tx.membership.findMany.mockResolvedValue([]);
    await expect(executePortalAction(studentAccess,input)).rejects.toMatchObject({status:403});
  });
  it("conceals a class not assigned to this faculty member",async()=>{
    tx.membership.findFirst.mockResolvedValue({...actor,role:"faculty",grants:[]});tx.portalOffering.findFirst.mockResolvedValue(null);
    const input=portalActionSchema.parse({action:"course.update",operationId:charge.operationId,offeringId:"foreign-group",title:"Class update",body:"Bring the reading notes."});
    await expect(executePortalAction(access,input)).rejects.toMatchObject({status:404});expect(tx.portalCourseUpdate.create).not.toHaveBeenCalled();
  });
  it("does not write request history when a guarded revision update fails",async()=>{
    tx.membership.findFirst.mockResolvedValue({...actor,grants:[{capability:"services.review",departmentId:null}]});tx.portalRequest.findFirst.mockResolvedValue({id:"request",studentMembershipId:"student",departmentId:"cse",kind:"leave",status:"in_review"});tx.portalRequest.updateMany.mockResolvedValue({count:0});
    const input=portalActionSchema.parse({action:"request.transition",operationId:charge.operationId,id:"request",revision:1,status:"resolved",message:"The request has been reviewed."});
    await expect(executePortalAction(access,input)).rejects.toMatchObject({status:409});expect(tx.portalRequestMessage.create).not.toHaveBeenCalled();expect(tx.portalWorkAudit.create).not.toHaveBeenCalled();
  });
});
