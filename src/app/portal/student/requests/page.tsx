import {ServiceWorkPage} from "../../../../components/portal/work-pages";
export const dynamic="force-dynamic";
export const metadata={title:"Service requests"};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){return <ServiceWorkPage role="student" params={await searchParams}/>;}
