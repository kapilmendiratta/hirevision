import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { showDate } from '@/lib/dates';
import { STAGES } from '@/lib/rules';
import { found, historyOf, jobLabel, openJobs, pageId } from '@/lib/queries';
import { addToJob, eraseCandidate, uploadResume, withdrawPermission } from '@/app/actions/candidates';
import { Form } from '@/components/form';
import { Check, Chip, Facts, Field, History, Id, Select, Table } from '@/components/ui';

export default async function Candidate({ params }) {
  const user = await need('candidates');
  const id = await pageId(params);
  const c = found(await sql`select * from candidates where id = ${id}`);
  const [files, apps, jobs, history] = await Promise.all([
    sql`select id, name from files where candidate_id = ${id} order by id desc`,
    sql`select a.id, a.stage, a.permission_on, j.id as job_id, j.title, k.name as client from applications a join jobs j on j.id = a.job_id join clients k on k.id = j.client_id where a.candidate_id = ${id} order by a.id desc`,
    openJobs(), historyOf('candidate_id', id)
  ]);
  const free = jobs.filter((j) => !apps.some((a) => a.job_id === j.id));
  return (
    <div className="page">
      <div className="top"><div><Link href="/candidates">Back to candidates</Link><h1>{c.name}</h1></div>{!c.erased_on && <Link className="btn alt" href={`/candidates/${id}/edit`}>Edit</Link>}</div>
      {c.erased_on && <div className="note">Personal details were deleted on {showDate(c.erased_on)}. The name is kept for the placement and invoice.</div>}
      {c.withdrawn_on && <div className="note bad">Withdrew permission to share their details on {showDate(c.withdrawn_on)}.</div>}
      {!c.erased_on && <Facts items={[['Phone', c.phone && <a href={`tel:${c.phone}`}>{c.phone}</a>], ['Email', c.email && <a href={`mailto:${c.email}`}>{c.email}</a>], ['Current role', c.title], ['Works at', c.employer], ['Experience', c.experience], ['City', c.location], ['Skills', c.skills], ['Notice period', c.notice], ['Current salary', c.current_salary], ['Expected salary', c.expected_salary]]} />}
      <section className="stack"><h2>Jobs</h2>
        <Table head={['Job', 'Stage', 'Permission to share']} count={apps.length} empty="Not in any job.">
          {apps.map((a) => <tr key={a.id}><th scope="row"><Link href={`/applications/${a.id}`}>{a.title}, {a.client}</Link></th><td><Chip>{STAGES[a.stage].name}</Chip></td><td>{a.permission_on ? showDate(a.permission_on) : 'Not given'}</td></tr>)}
        </Table></section>
      {!c.erased_on && <div className="cols">
        <div className="panel"><h2>Resumes</h2>
          {files.map((f) => <a key={f.id} href={`/files/${f.id}`}>{f.name}</a>)}
          <Form action={uploadResume} submit="Save resume" alt reset><Id value={id} /><Field label="PDF or Word, up to 4 MB" name="file" type="file" accept=".pdf,.doc,.docx" required /></Form></div>
        {!c.withdrawn_on && free.length > 0 && <div className="panel"><h2>Consider for another job</h2>
          <Form action={addToJob} submit="Add to shortlist" alt><Id value={id} /><Select label="Job" name="job" options={free.map((j) => [j.id, jobLabel(j)])} /></Form></div>}
      </div>}
      <History rows={history} />
      {!c.erased_on && <details><summary>Privacy requests</summary><div className="cols">
        {!c.withdrawn_on && <div className="panel"><h2>Candidate withdraws permission</h2><p>Stops every open application. Their details stay until you delete them.</p><Form action={withdrawPermission} submit="Record withdrawal" alt><Id value={id} /></Form></div>}
        {can(user, 'jobs.edit') && <div className="panel"><h2>Delete their details</h2><p>Removes contact details, resumes and history. If they were placed, only the name is kept for the invoice.</p>
          <Form action={eraseCandidate} submit="Delete details" alt><Id value={id} /><Check name="sure">I understand this cannot be undone</Check></Form></div>}
      </div></details>}
    </div>
  );
}
