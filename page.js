import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { showDate, today } from '@/lib/dates';
import { Chip, Table } from '@/components/ui';

export const metadata = { title: 'Requirements' };

export default async function Jobs({ searchParams }) {
  const user = await need('jobs.view');
  const past = (await searchParams).past === '1';
  const rows = await sql`
    select j.*, k.name as client, u.name as recruiter, (select count(*)::int from applications where job_id = j.id and stage = 'joined') as joined
    from jobs j join clients k on k.id = j.client_id left join users u on u.id = j.recruiter_id
    where ${past ? sql`j.status <> 'open'` : sql`j.status = 'open'`} order by j.replaces_id is null, j.target_on, j.id desc limit 300`;
  return (
    <div className="page">
      <div className="top"><h1>Requirements</h1>{can(user, 'jobs.edit') && <Link className="btn" href="/jobs/new">Add requirement</Link>}</div>
      <Table head={['Job', 'Client', 'Recruiter', 'Target', 'Joined']} count={rows.length} empty={past ? 'No finished jobs yet.' : 'No open jobs.'}>
        {rows.map((j) => (
          <tr key={j.id}><th scope="row"><Link href={`/pipeline?job=${j.id}`}>{j.title}</Link> {j.replaces_id && <Chip tone="due">Free replacement</Chip>}</th>
            <td>{j.client}</td><td>{j.recruiter}</td>
            <td>{past ? { filled: 'Filled', closed: 'Closed' }[j.status] : j.target_on < today() ? <Chip tone="bad">{showDate(j.target_on)}</Chip> : showDate(j.target_on)}</td><td>{j.joined} of {j.openings}</td></tr>
        ))}
      </Table>
      <div><Link href={past ? '/jobs' : '/jobs?past=1'}>{past ? 'Show open jobs' : 'Show filled and closed jobs'}</Link></div>
    </div>
  );
}
