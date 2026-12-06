import Link from "next/link";
import { Icon } from "../ui/icon";
import { morphHref } from "../../morph/slots";
import { asTitle, type Enrolled } from "../../morph/enrolment";

type Subject = Enrolled & { percent: number | null };

/**
 * A straight yes or no to "do I have <subject>?", checked against the student's current enrolment on the
 * server. A no lists the subjects they do have; a yes links to that subject's view.
 */
export function EnrolmentAnswer({ q, asked, found, subjects, term }: { q: string; asked: string; found: Enrolled | null; subjects: Subject[]; term: string | null }) {
  const when = term ? `this term (${term})` : "this term";
  const name = asTitle(asked);
  return <div className="morph nf enrol">
    <section className="nf-hero" aria-labelledby="enrol-title" data-answer={found ? "yes" : "no"}>
      <span className="nf-mark enrol-mark" aria-hidden="true"><Icon name={found ? "check" : "book"} width={28} height={28}/>{!found && <i/>}</span>
      <div>
        <p className="morph-query"><Icon name="spark" width={16} height={16} style={{ color: "var(--signal)", flex: "none" }}/><q>{q}</q></p>
        <h1 id="enrol-title">{found
          ? <>Yes, {found.title} ({found.code}) is one of your subjects</>
          : <>No, {name} isn’t one of your subjects</>}</h1>
        <p className="nf-why">{found
          ? `It is in your enrolment for ${when}.`
          : subjects.length
            ? `It isn’t in your enrolment for ${when}. Checked by name, course code and initials against your ${subjects.length} enrolled ${subjects.length === 1 ? "subject" : "subjects"}.`
            : `You have no enrolled subjects ${when}, so there is nothing to match it against.`}</p>
        {found && <p className="enrol-actions">
          <Link className="primary-button" href={morphHref(`show ${found.code}`)}>Open {found.code}<Icon name="arrow" width={16} height={16}/></Link>
          <Link className="secondary-button" href="/portal/student/subjects">All subjects</Link>
        </p>}
      </div>
    </section>

    {!found && subjects.length > 0 && <section className="nf-section" aria-labelledby="enrol-list">
      <h2 id="enrol-list" className="nf-title">Your subjects {when}</h2>
      <p className="nf-sub">Pick one to see its attendance, coursework and exams together.</p>
      <ul className="nf-pages">{subjects.map((s) => <li key={s.code}><Link href={morphHref(`show ${s.code}`)}>
        <span className="tag">{s.code}</span><span>{s.title}</span>
        <small className="enrol-pct">{s.percent === null ? "No classes yet" : `${Math.floor(s.percent * 10) / 10}% attendance`}</small>
      </Link></li>)}</ul>
    </section>}
  </div>;
}

/**
 * "Who teaches <subject>?", answered from the faculty recorded on the student's own offering. A subject the
 * student is not enrolled in gets the same list of their subjects as the enrolment answer.
 */
export function TeacherAnswer({ q, asked, found, teacher, offeringId, subjects, term }: { q: string; asked: string; found: Enrolled | null; teacher: string | null; offeringId: string | null; subjects: Subject[]; term: string | null }) {
  if (!found || !teacher || !offeringId) return <EnrolmentAnswer q={q} asked={asked} found={found} subjects={subjects} term={term}/>;
  return <div className="morph nf enrol">
    <section className="nf-hero" aria-labelledby="teacher-title" data-answer="yes">
      <span className="nf-mark enrol-mark" aria-hidden="true"><Icon name="person" width={28} height={28}/></span>
      <div>
        <p className="morph-query"><Icon name="spark" width={16} height={16} style={{ color: "var(--signal)", flex: "none" }}/><q>{q}</q></p>
        <h1 id="teacher-title">{teacher} teaches {found.title} ({found.code})</h1>
        <p className="nf-why">From the faculty recorded on your {found.code} class{term ? ` for ${term}` : ""}.</p>
        <p className="enrol-actions">
          <Link className="primary-button" href={`/portal/student/courses/${offeringId}`}>Open {found.code}<Icon name="arrow" width={16} height={16}/></Link>
          <Link className="secondary-button" href="/portal/student/timetable">Timetable</Link>
        </p>
      </div>
    </section>
  </div>;
}
