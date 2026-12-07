import { requirePortalRole } from "../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs,PageIntro } from "../../../components/site/page-parts";
import { searchReadingCatalogue } from "../../../domain/university/library-queries";
import { courseHref,departmentSlug } from "../../../domain/university/public-queries";
import { listFacilities } from "../../../domain/university/site-queries";
export const dynamic="force-dynamic";
export const metadata:Metadata={title:"Library and reading catalogue",description:"Find books in course reading lists, related syllabi, library hours and rules."};
type Props={searchParams:Promise<Record<string,string|string[]|undefined>>};
const one=(value:string|string[]|undefined)=>typeof value==="string" ? value:undefined;
export default async function LibraryPage({searchParams}:Props) {
  await requirePortalRole("student", "/library");
  const params=await searchParams;
  const [result,facilities]=await Promise.all([searchReadingCatalogue({q:one(params.q),department:one(params.department),page:Number(one(params.page) ?? 1)}),listFacilities()]);
  const library=facilities.find(f=>f.slug==="central-library");
  const filters={q:result.q,department:result.department ? departmentSlug(result.department.id):one(params.department) ?? ""};
  const pageHref=(page:number)=>"/library?"+new URLSearchParams(Object.entries({...filters,page:String(page)}).filter(([,value])=>Boolean(value))).toString();
  return <>
    <Breadcrumbs trail={[{href:"/campus",label:"Campus"},{label:"Library"}]}/>
    <PageIntro kicker="CENTRAL LIBRARY" title="Library reading catalogue"><p>Find the books listed in course syllabi. Search by title, author or course, then open a course to see its syllabus and learning outcomes.</p></PageIntro>
    <div className="library-layout">
    <section className="site-section library-search" aria-labelledby="reading-title"><h2 id="reading-title">Find a reading</h2>
      <form key={JSON.stringify(filters)} className="filter-bar" role="search" action="/library" method="get">
        <label>Title, author, publisher or course<input type="search" name="q" defaultValue={result.q} maxLength={80} placeholder="e.g. Algorithms or CS2101"/></label>
        <label>Reading department<select name="department" defaultValue={filters.department}><option value="">All departments</option>{result.unknownDepartment && <option value={filters.department}>Unknown department</option>}{result.departments.map(d=><option key={d.id} value={departmentSlug(d.id)}>{d.name}</option>)}</select></label>
        <button className="primary-button" type="submit">Search readings</button>
        {(filters.q || filters.department) && <Link className="text-link" href="/library">Clear filters</Link>}
      </form>
      {result.unknownDepartment && <p className="notice" role="status">That department is not in the university catalogue. Choose a listed department or clear the filters.</p>}
      <p className="muted" role="status">{result.total ? `${result.total} matching ${result.total===1 ? "title":"titles"} · page ${result.page} of ${result.pages}`:"No readings match these filters."}</p>
      {result.items.length ? <ol className="reading-list">{result.items.map(book=><li key={book.id} id={`book-${book.id}`} className="reading-card"><span className="reading-symbol" aria-hidden="true">▤</span><div><h3>{book.title}</h3><p className="reading-author">{book.authors}</p><p className="muted">{book.publisher}</p><p className="reading-source">Listed in {book.courses.length} {book.courses.length===1 ? "course":"courses"}</p><ul className="reading-courses">{book.courses.slice(0,4).map(c=><li key={c.code}><Link className="text-link" href={courseHref(c.code)}>{c.code} · {c.title}</Link></li>)}</ul>{book.courses.length>4 && <details className="reading-more"><summary>Show {book.courses.length-4} more course references</summary><ul>{book.courses.slice(4).map(c=><li key={c.code}><Link className="text-link" href={courseHref(c.code)}>{c.code} · {c.title}</Link></li>)}</ul></details>}</div></li>)}</ol>:<div className="site-card"><p>Try a shorter title, an author’s surname or a course code. Courses without reading references still have their syllabus pages.</p><Link className="text-link" href="/academics/courses">Browse the course catalogue</Link></div>}
      {result.pages>1 && <nav className="pager" aria-label="Reading catalogue pages">{result.page>1 && <Link className="text-link" href={pageHref(result.page-1)}>Previous page</Link>}{result.page<result.pages && <Link className="text-link" href={pageHref(result.page+1)}>Next page</Link>}</nav>}
    </section>
    <div className="library-intro library-side">
      <div className="library-note"><span className="page-kicker">COURSE READING CATALOGUE</span><p><strong>{result.bookCount} titles</strong> across {result.courseCount} active course reading lists.</p><p>These are bibliography references, not a live stock list. Copies, shelf locations and borrowing availability must be checked with the library counter.</p></div>
      <aside className="site-card library-hours" aria-label="Library information"><h2>{library?.name ?? "Library information"}</h2>{library ? <><p>{library.location}</p><p>{library.hours}</p><p className="muted">Run by {library.office.name}.</p></>:<p role="status">Library hours and location are not published yet.</p>}<div className="library-links">{library?.policySlug && <Link className="text-link" href={`/policies/${library.policySlug}`}>Library rules</Link>}<Link className="text-link" href="/contact">Office directory</Link></div></aside>
    </div>
    </div>
    <p className="provenance">Reading references come from the current university course catalogue. Books with the same title, authors and publisher share one entry; no stock, ISBN or edition is inferred.</p>
  </>;
}
