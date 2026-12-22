import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { STAGES } from '@/lib/rules';
import { jobLabel, openJobs } from '@/lib/queries';
import { Pick } from '@/components/nav';

export const metadata = { title: 'Pipeline' };

export default async function Pipeline({ searchParams }) {
  const user = await need('jobs.view');
  const jobs = [...(await openJobs())];
  const wanted = Number((await searchParams).job) || jobs[0]?.id;
  if (!wanted) return <div className="page"><h1>Pipeline</h1><p>There are no open jobs. <Link href="/jobs">Go to requirements</Link></p></div>;
  const [job] = await sql`
    select j.*, k.name as client, u.name as recruiter, old.name as leaver from jobs j join clients k on k.id = j.client_id left join users u on u.id = j.recruiter_id
    left join placements p on p.id = j.replaces_id left join applications a on a.id = p.application_id left join candidates old on old.id = a.candidate_id
    where j.id = ${wanted > 2147483647 || !Number.isInteger(wanted) ? 0 : wanted}`;
  if (!job) return <div className="page"><h1>Pipeline</h1><p>This job was not found. <Link href="/jobs">Go to requirements</Link></p></div>;
  if (!jobs.some((j) => j.id === job.id)) jobs.unshift(job);
  const cards = await sql`select a.id, a.stage, c.name, c.title, c.experience from applications a join candidates c on c.id = a.candidate_id where a.job_id = ${job.id} order by a.updated_at desc`;
  const { closed, ...lanes } = STAGES;
  const out = cards.filter((c) => c.stage === 'closed');
  const needs = [job.skills, job.experience, job.salary, job.notice && `notice up to ${job.notice}`].filter(Boolean).join('; ');
  return (
    <div className="page">
      <div className="top" style={{ alignItems: 'end' }}>
        <div><h1>Pipeline</h1><p className="quiet">{[job.client, job.location, `recruiter ${job.recruiter}`].filter(Boolean).join(', ')}<br />Needs: {needs}</p></div>
        <div className="row" style={{ alignItems: 'end' }}>
          <Pick label="Job" name="job" value={job.id} options={jobs.map((j) => [j.id, jobLabel(j)])} />
          {can(user, 'jobs.edit') && <Link className="btn alt" href={`/jobs/${job.id}`}>Edit job</Link>}
          {job.status === 'open' && <Link className="btn" href={`/import?job=${job.id}`}>Import resumes</Link>}
        </div>
      </div>
      {job.status !== 'open' && <div className="note">This job is {job.status}.</div>}
      {job.leaver && <div className="note">Free replacement for {job.leaver}. No new fee.</div>}
      <div className="scroll"><div className="board">
        {Object.entries(lanes).map(([key, s]) => {
          const items = cards.filter((c) => c.stage === key);
          return (
            <section className="lane" key={key}><h2><span>{s.name}</span><span>{items.length}</span></h2>
              {items.map((c) => <Link className="card" key={c.id} href={`/applications/${c.id}`}>{c.name}<span>{[c.title, c.experience].filter(Boolean).join(', ')}</span><em>{s.next}</em></Link>)}
            </section>
          );
        })}
      </div></div>
      {out.length > 0 && <details><summary>{closed.name} ({out.length})</summary><div className="row">{out.map((c) => <Link className="card" key={c.id} href={`/applications/${c.id}`}>{c.name}</Link>)}</div></details>}
      {job.notes && <section><h2>Job description and notes</h2><p className="pre">{job.notes}</p></section>}
    </div>
  );
}
