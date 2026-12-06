import { requirePortalRole } from "../../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { Breadcrumbs, PageIntro } from "../../../../components/site/page-parts";
import { categoryLabels, courseHref, departmentSlug, listDepartments, searchCourses } from "../../../../domain/university/public-queries";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Course catalogue" };

type Props = { searchParams: Promise<{ [key: string]: string | string[] | undefined }> };
const one = (v: string | string[] | undefined) => typeof v === "string" ? v : undefined;

export default async function CoursesPage({ searchParams }: Props) {
  await requirePortalRole("student", "/academics/courses");
  const params = await searchParams;
  const [result, departments] = await Promise.all([
    searchCourses({ q: one(params.q), department: one(params.department), category: one(params.category), page: Number(one(params.page) ?? 1) || 1 }),
    listDepartments(),
  ]);
  const filters = { q: result.q, department: result.departmentId ? departmentSlug(result.departmentId) : "", category: result.category ?? "" };
  const pageHref = (page: number) => "/academics/courses?" + new URLSearchParams(Object.entries({ ...filters, page: String(page) }).filter(([, v]) => v)).toString();
  const filtered = Boolean(filters.q || filters.department || filters.category);
  return <>
    <Breadcrumbs trail={[{ label: "Course catalogue" }]}/>
    <PageIntro title="Course catalogue">
      <p>Every active course with its syllabus, outcomes and the programmes that include it.</p>
    </PageIntro>
    <form className="filter-bar" role="search" action="/academics/courses" method="get">
      <label>Course code or title<input type="search" name="q" defaultValue={filters.q} maxLength={80} placeholder="e.g. CS2101 or Database"/></label>
      <label>Department<select name="department" defaultValue={filters.department}>
        <option value="">All departments</option>
        {departments.map((d) => <option key={d.id} value={departmentSlug(d.id)}>{d.name}</option>)}
      </select></label>
      <label>Category<select name="category" defaultValue={filters.category}>
        <option value="">All categories</option>
        {Object.entries(categoryLabels).map(([code, label]) => <option key={code} value={code}>{label}</option>)}
      </select></label>
      <button className="primary-button" type="submit">Search</button>
      {filtered && <Link className="text-link" href="/academics/courses">Clear</Link>}
    </form>
    <p role="status" className="muted">{result.total === 0 ? "No courses match." : `${result.total} ${result.total === 1 ? "course" : "courses"}${filtered ? " match" : ""} · page ${result.page} of ${result.pages}`}</p>
    {result.total === 0 ? <div className="site-card">
      <p>Try a shorter word, a course code such as <strong>MA1101</strong>, or clear the filters. Programme pages list every course semester by semester.</p>
      
    </div> : <div className="table-scroll" tabIndex={0} role="region" aria-label="Course catalogue">
      <table className="data-table catalogue-table">
        <thead><tr><th scope="col">Code</th><th scope="col">Course</th><th scope="col">Credits</th><th scope="col">Category</th><th scope="col">Department</th></tr></thead>
        <tbody>{result.items.map((c) => <tr key={c.code}>
          <td data-label="Code">{c.code}</td><td data-label="Course"><Link className="text-link" href={courseHref(c.code)}>{c.title}</Link></td><td data-label="Credits">{c.credits}</td>
          <td data-label="Category">{categoryLabels[c.category] ?? c.category}</td><td data-label="Department"><span>{c.department.code}</span></td>
        </tr>)}</tbody>
      </table>
    </div>}
    {result.pages > 1 && <nav className="pager" aria-label="Pages">
      {result.page > 1 && <Link className="text-link" href={pageHref(result.page - 1)}>Previous page</Link>}
      {result.page < result.pages && <Link className="text-link" href={pageHref(result.page + 1)}>Next page</Link>}
    </nav>}
  </>;
}
