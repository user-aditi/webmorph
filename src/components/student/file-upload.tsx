"use client";
import {useState} from "react";
import {useRouter} from "next/navigation";
import {useHydrated} from "../use-hydrated";
type Meta={id:string;filename:string;revision:number;size:number};
/** Upload form. `inline` is a one-row control (choose, upload) for table cells, with no expanding panel. */
export function FileUpload({kind,recordKey,current,label,hideCurrent=false,inline=false}:{kind:"resume"|"assignment";recordKey:string;current:Meta|null;label:string;hideCurrent?:boolean;inline?:boolean}){
 const [busy,setBusy]=useState(false),[message,setMessage]=useState(""),[error,setError]=useState(""),[chosen,setChosen]=useState("");const router=useRouter(),ready=useHydrated();
 async function upload(e:React.FormEvent<HTMLFormElement>){e.preventDefault();setBusy(true);setError("");setMessage("");const form=e.currentTarget,data=new FormData(form);data.set("kind",kind);data.set("recordKey",recordKey);data.set("revision",String(current?.revision??0));try{const response=await fetch("/api/student-files",{method:"POST",body:data,credentials:"same-origin"});const result=await response.json();if(!response.ok)throw new Error(response.status===409?"This file changed. Reload before replacing it.":result.error?.code==="INVALID_FILE"?"Choose a valid PDF or DOCX up to 5 MB.":response.status===413?"The file must be 5 MB or smaller.":"Could not upload the file. Try again.");setMessage(kind==="resume"?"Resume updated.":"Assignment submitted.");form.reset();router.refresh();}catch(e){setError((e as Error).message);}finally{setBusy(false);}}
 if(inline)return <div className="upload-inline">
  {current&&<a className="upload-current" href={`/api/student-files/${current.id}`}>{current.filename}<small>v{current.revision}</small></a>}
  <form onSubmit={async e=>{await upload(e);setChosen("");}} className="upload-row">
   <label className="upload-choose"><input name="file" type="file" accept=".pdf,.docx" required aria-label={label} onChange={e=>{setChosen(e.currentTarget.files?.[0]?.name??"");setError("");setMessage("");}}/><span>{chosen||(current?"Choose new file":"Choose file")}</span></label>
   <button className="primary-button upload-go" disabled={!ready||busy||!chosen}>{busy?"Uploading…":current?"Replace":"Upload"}</button>
  </form>
  <small className="upload-note">PDF or DOCX, up to 5 MB</small>
  {error&&<p role="alert" className="form-error">{error}</p>}{message&&<p role="status" className="form-notice">{message}</p>}
 </div>;
 return <div className="file-manager">{current&&!hideCurrent&&<p className="current-file"><a className="text-link" href={`/api/student-files/${current.id}`}>{current.filename}</a><small>{Math.ceil(current.size/1024)} KB · version {current.revision}</small></p>}<form onSubmit={upload} className="workspace-form upload-form"><label>{label}<input name="file" type="file" accept=".pdf,.docx" required/></label><small>PDF or DOCX · up to 5 MB · private to your account</small><button className="primary-button" disabled={!ready||busy}>{busy?"Uploading…":current?"Update file":"Upload file"}</button></form>{error&&<p role="alert" className="form-error">{error}</p>}{message&&<p role="status" className="form-notice">{message}</p>}</div>;
}
