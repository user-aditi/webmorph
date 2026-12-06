import {RequestWorkDetail} from "../../../../../components/portal/work-pages";
export const dynamic="force-dynamic";
export default async function Page({params}:{params:Promise<{id:string}>}){return <RequestWorkDetail role="student" id={(await params).id}/>;}
