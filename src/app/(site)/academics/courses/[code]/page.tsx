import { requirePortalRole } from "../../../../../services/portal-session";
import Link from "next/link";
import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import { Breadcrumbs, Facts, PageIntro } from "../../../../../components/site/page-parts";
import { categoryLabels, courseHref, getCourse, kindLabels } from "../../../../../domain/university/public-queries";
import { peopleTeaching } from "../../../../../domain/university/site-queries";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ code: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const course = await getCourse((await params).code);
  return course ? { title: `${course.code} ${course.title}`, description: course.description } : { title: "Course not found" };
}

export default async function CoursePage({ params }: Props) {
  await requirePortalRole("student", "/academics/courses");
  const { code } = await params;
  const course = await getCourse(code);
  if (!course) notFound();
  if (code !== code.toLowerCase()) permanentRedirect(courseHref(course.code));
  const teachers = await peopleTeaching(course.id);
  return <>
    <Breadcrumbs trail={[{ href: "/academics/courses", label: "Course catalogue" }, { label: course.code }]}/>
    <PageIntro kicker={`${course.code} · ${course.department.name}`} title={course.title}>
      <p>{course.description}</p>
      <Facts items={[
        ["Credits", course.credits === 0 ? "Non-credit" : course.credits],
        ["Weekly hours (L-T-P)", `${course.lectureHours}-${course.tutorialHours}-${course.practicalHours}`],
        ["Category", categoryLabels[course.category] ?? course.category],
        ["Course type", kindLabels[course.kind] ?? course.kind],
      ]}/>
    </PageIntro>

    <nav className="reading-index" aria-label="Course sections"><strong>Explore this course</strong><ul>{course.units.length>0 && <li><a href="#syllabus">Syllabus</a></li>}{course.experiments.length>0 && <li><a href="#lab">Laboratory exercises</a></li>}<li><a href="#outcomes">Learning outcomes</a></li>{course.textbooks.length>0 && <li><a href="#books">Recommended reading</a></li>}</ul></nav>
    <div className="two-column-layout">
      <div>
        {course.units.length > 0 && <section className="site-section" aria-labelledby="syllabus">
          <h2 id="syllabus">Syllabus</h2>
          <ol className="unit-list">
            {course.units.map((u) => <li key={u.number}><h3>Unit {u.number} · {u.title}</h3><p>{u.topics.join("; ")}.</p></li>)}
          </ol>
        </section>}
        {course.experiments.length > 0 && <section className="site-section" aria-labelledby="lab">
          <h2 id="lab">Laboratory exercises</h2>
          <ol className="numbered">{course.experiments.map((e) => <li key={e}>{e}</li>)}</ol>
        </section>}
        {course.units.length === 0 && course.experiments.length === 0 && <section className="site-section">
          <h2>How this course runs</h2>
          <p>This is a {kindLabels[course.kind]?.toLowerCase() ?? "supervised"} course without a lecture syllabus. Work is planned with a supervisor and assessed through reviews, a report and a presentation.</p>
        </section>}
        <section className="site-section" aria-labelledby="outcomes">
          <h2 id="outcomes">Course outcomes</h2>
          <p className="muted">On completing the course, a student will be able to:</p>
          <ol className="numbered outcome-list">{course.outcomes.map((o, i) => <li key={o}><abbr title={`Course outcome ${i + 1}`}>CO{i + 1}</abbr> {o}</li>)}</ol>
        </section>
        {course.textbooks.length > 0 && <section className="site-section" aria-labelledby="books">
          <h2 id="books">Recommended reading</h2>
          <ul className="plain-list">{course.textbooks.map((b) => <li key={b.title}><strong>{b.title}</strong><small>{b.authors} · {b.publisher}</small></li>)}</ul>
        </section>}
      </div>
      <aside className="side-panel" aria-label="Related">
        <section>
          <h2>Before this course</h2>
          {course.prerequisites.length ? <ul className="link-list">{course.prerequisites.map(({ required: r }) => <li key={r.code}><Link className="text-link" href={courseHref(r.code)}>{r.code} {r.title}</Link></li>)}</ul> : <p className="muted">No prerequisite courses.</p>}
        </section>
        {course.requiredBy.length > 0 && <section>
          <h2>Leads to</h2>
          <ul className="link-list">{course.requiredBy.map(({ course: c }) => <li key={c.code}><Link className="text-link" href={courseHref(c.code)}>{c.code} {c.title}</Link></li>)}</ul>
        </section>}
        {teachers.length > 0 && <section>
          <h2>Taught by</h2>
          <ul className="plain-list">{teachers.map((t) => <li key={t.slug}><span>{t.name}</span><small>{t.designation}</small></li>)}</ul>
        </section>}
        <section>
          <h2>Offered in</h2>
          {course.curricula.length ? <ul className="plain-list">{course.curricula.map((p) => <li key={p.regulation.id}>
            <span>{p.regulation.programme.name}</span>
            <small>Semester {p.semester} · {p.regulation.code}{p.electiveGroupName ? ` · ${p.electiveGroupName}` : ""}</small>
          </li>)}</ul> : <p className="muted">Not currently part of a programme curriculum.</p>}
        </section>
        <section>
          <h2>Department</h2>
          <p><span>{course.department.name}</span></p>
        </section>
        <p className="provenance">University course catalogue · syllabus revision {course.revision}</p>
      </aside>
    </div>
  </>;
}
