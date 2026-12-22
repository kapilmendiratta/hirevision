import Link from 'next/link';
import { need } from '@/lib/auth';
import { sql } from '@/lib/db';
import { showDate, today } from '@/lib/dates';
import { Chip, Table } from '@/components/ui';

export const metadata = { title: 'Interviews' };

export default async function Interviews() {
  await need('candidates');
  const now = today();
  const rows = await sql`
    select i.*, c.name, j.title, k.name as client from interviews i join applications a on a.id = i.application_id join candidates c on c.id = a.candidate_id
    join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
    where i.result is null and a.stage = 'interview' order by i.on_date, i.at_time`;
  return (
    <div className="page"><h1>Interviews</h1>
      <Table head={['When', 'Candidate', 'Job', 'Round', 'Type']} count={rows.length} empty="No interviews are booked.">
        {rows.map((i) => (
          <tr key={i.id}><td><Chip tone={i.on_date < now ? 'bad' : i.on_date === now ? 'due' : ''}>{i.on_date === now ? 'Today' : showDate(i.on_date)}, {i.at_time}</Chip></td>
            <th scope="row"><Link href={`/applications/${i.application_id}`}>{i.name}</Link></th><td>{i.title}, {i.client}</td><td>{i.round}</td><td>{i.mode}</td></tr>
        ))}
      </Table>
      <p className="quiet">An interview in red has passed and needs its result. Today shows who to remind one day before.</p></div>
  );
}
