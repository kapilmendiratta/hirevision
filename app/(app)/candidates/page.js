import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { addDays, today } from '@/lib/dates';
import { STAGES } from '@/lib/rules';
import { eraseInactive } from '@/app/actions/candidates';
import { Form } from '@/components/form';
import { Check, Chip, Field, Table } from '@/components/ui';

export const metadata = { title: 'Candidates' };
const LIMIT = 100;

export default async function Candidates({ searchParams }) {
  const user = await need('candidates');
  const { q: raw = '', old } = await searchParams;
  const words = String(raw).trim().toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6);
  const wanted = words.map((w) => sql`and strpos(lower(concat_ws(' ', c.name, c.title, c.skills, c.location, c.employer, c.email, c.phone)), ${w}) > 0`);
  const where = sql`where c.erased_on is null ${wanted.reduce((a, b) => sql`${a} ${b}`, sql``)} ${old ? sql`and c.active_at < ${addDays(today(), -365)}` : sql``}`;
  const [rows, [{ n }]] = await Promise.all([
    sql`select c.*, a.id as app_id, a.stage, a.title as job, a.client from candidates c
      left join lateral (select a.id, a.stage, j.title, k.name as client from applications a join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
        where a.candidate_id = c.id order by a.stage = 'closed', a.updated_at desc limit 1) a on true
      ${where} order by c.active_at desc, c.id desc limit ${LIMIT}`,
    sql`select count(*)::int as n from candidates c ${where}`
  ]);
  return (
    <div className="page">
      <div className="top"><h1>Candidates</h1><Link className="btn" href="/import">Import resumes</Link></div>
      {old && <div className="note">These candidates have had no activity for 12 months.</div>}
      {old && n > 0 && can(user, 'owner') && <Form action={eraseInactive} submit="Delete their details" alt><Check name="sure">Delete the details and resumes of all {n}. This cannot be undone.</Check></Form>}
      <form className="row" role="search"><div style={{ flex: '0 1 420px' }}><Field label="Search by name, skill, city, phone or email" type="search" name="q" defaultValue={String(raw)} /></div><button className="btn alt" style={{ alignSelf: 'end' }}>Search</button></form>
      <Table head={['Candidate', 'Skills', 'City', 'Latest job', 'Stage']} count={rows.length} empty={words.length ? 'No candidate matches that search.' : 'No candidates here.'}>
        {rows.map((c) => (
          <tr key={c.id}><th scope="row"><Link href={`/candidates/${c.id}`}>{c.name}</Link></th><td>{c.skills.slice(0, 120)}</td><td>{c.location}</td>
            <td>{c.app_id && <Link href={`/applications/${c.app_id}`}>{c.job}, {c.client}</Link>}</td><td>{c.stage && <Chip tone={c.stage === 'joined' ? 'ok' : c.stage === 'shortlisted' ? 'due' : ''}>{STAGES[c.stage].name}</Chip>}</td></tr>
        ))}
      </Table>
      {n > LIMIT && <p className="quiet">Showing {LIMIT} of {n}. Search to narrow the list.</p>}
    </div>
  );
}
