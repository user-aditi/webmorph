import {ServiceWorkPage} from "../../../../components/portal/work-pages";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){return <ServiceWorkPage role="student" params={await searchParams}/>;}
