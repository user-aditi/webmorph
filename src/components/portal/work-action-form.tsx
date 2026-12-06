"use client";
import {useRef,useState} from "react";
import {useRouter} from "next/navigation";
import {useHydrated} from "../use-hydrated";

const errors:Record<string,string>={FORBIDDEN:"Your current role cannot perform this action.",NOT_FOUND:"This record is unavailable to your current role. Reload the page.",UNAUTHENTICATED:"Your session ended. Sign in again before saving.",CONFLICT:"This record changed or the operation is already being processed. Reload before trying again.",INVALID_RELATIONSHIP:"Choose a course in the cohort curriculum, faculty from its department, and students from that cohort.",INVALID_INPUT:"Check the required fields, dates and amount, then try again.",PROCEDURE_CHANGED:"The published procedure changed. Reload and review the current version before submitting.",INVALID_TRANSITION:"This request has moved to another stage. Reload to see the current actions."};
export function WorkActionForm({action,record={},label,children,confirm,onReset}:{action:string;record?:Record<string,string|number>;label:string;children?:React.ReactNode;confirm?:string;onReset?:()=>void}){
  const ready=useHydrated(),router=useRouter(),[busy,setBusy]=useState(false),[error,setError]=useState(""),[message,setMessage]=useState("");
  const operation=useRef<{signature:string;id:string}|null>(null);
  async function submit(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();if(busy||!ready)return;if(confirm&&!window.confirm(confirm))return;
    const form=event.currentTarget,values=new FormData(form);
    const fields:Record<string,unknown>=Object.fromEntries(values.entries());
    if(action==="offering.create")fields.studentIds=values.getAll("studentIds");
    const data={...fields,...record,action},signature=JSON.stringify(data);
    if(operation.current?.signature!==signature)operation.current={signature,id:crypto.randomUUID()};
    setBusy(true);setError("");setMessage("");
    try{
      const response=await fetch("/api/portal/work",{method:"POST",credentials:"same-origin",cache:"no-store",headers:{"Content-Type":"application/json"},body:JSON.stringify({...data,operationId:operation.current!.id})});
      const body=await response.json();if(!response.ok){setError(errors[body.error?.code]??"The service could not save this change. Your draft is kept; try again.");return;}
      setMessage(action==="course.update"?"Class update published.":action==="offering.create"?"Teaching group created.":action==="offering.archive"?"Teaching group archived.":action==="charge.create"?"Charge recorded.":action==="charge.reverse"?"Charge reversed; the original record is retained.":action==="request.create"?"Request submitted to the office.":action==="request.reply"?"Reply sent to the office.":"Request updated successfully.");
      operation.current=null;form.reset();router.refresh();
    }catch{setError("The service could not confirm this change. Your draft is kept. Submit the same draft again to check it safely.");}finally{setBusy(false);}
  }
  return <form className="workspace-form role-action-form" onSubmit={submit} onReset={onReset}>
    <fieldset className="work-form-fields" disabled={!ready||busy}>{children}</fieldset>
    <noscript><p className="account-note">Enable JavaScript to submit changes. You can still read your records.</p></noscript>
    {error&&<p className="form-error" role="alert">{error}</p>}
    {message&&<p className="form-notice" role="status">{message}</p>}
    <button className="primary-button" type="submit" disabled={!ready||busy}>{busy?"Saving…":label}</button>
  </form>;
}
