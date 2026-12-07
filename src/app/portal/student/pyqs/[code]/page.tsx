import Link from "next/link";
import {notFound} from "next/navigation";
import {requirePortalRole} from "../../../../../services/portal-session";
import {getCourse} from "../../../../../domain/university/public-queries";
import {morphHref} from "../../../../../morph/slots";
export default async function Paper({params}:{params:Promise<{code:string}>}){await requirePortalRole("student", "/portal/student/pyqs");const course=await getCourse((await params).code);if(!course)notFound();const questions=course.units.slice(0,5),marks=questions.length?Math.floor(60/questions.length):60;
 return <><header className="page-heading"><div><p className="eyebrow">Practice paper · 2025</p><h1>{course.code}</h1><p>{course.title}</p></div><div className="actions"><Link className="primary-button" href={morphHref(`Prepare me for my ${course.code} exam`)}>Prep plan for {course.code}</Link><Link className="secondary-button" href="/portal/student/pyqs">All practice papers</Link></div></header>
 <div className="paper-layout">{questions.length>1&&<nav className="unit-index" aria-label="Units"><b>Units</b><ol>{questions.map(u=><li key={u.number}><a href={`#unit-${u.number}`}><span>U{u.number}</span>{u.title}</a></li>)}</ol></nav>}
 <article className="question-paper"><header><div className="paper-meta"><span>{course.code}</span><span>Time: 3 hours</span><span>Max marks: {marks*Math.max(questions.length,1)}</span></div><h2>{course.title}</h2><small>Answer all questions. Explain your reasoning and illustrate with a worked example where appropriate.</small></header>
 {questions.length?<ol>{questions.map(u=><li key={u.number} id={`unit-${u.number}`}><h3>{u.title}</h3><span className="marks">[{marks}]</span><p>Explain {u.topics[0]??u.title}. Compare the relevant approaches and illustrate your answer with an example.</p></li>)}</ol>:<p>Discuss the methods and learning outcomes of {course.title}, illustrating your answer with a practical example.</p>}
 <p className="provenance">Project-authored example derived from syllabus revision {course.revision}. It is not a historical examination record or an officially issued paper.</p></article></div></>;}
