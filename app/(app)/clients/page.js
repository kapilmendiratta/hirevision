import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { days } from '@/lib/dates';
import { Chip, Table } from '@/components/ui';
import { feeText } from '@/lib/words';

export const metadata = { title: 'Clients' };

export default async function Clients() {
  const user = await need('clients.view');
  const rows = await sql`select k.*, (select count(*)::int from jobs where client_id = k.id and status = 'open') as open from clients k order by lower(name)`;
  return (
    <div className="page">
      <div className="top"><h1>Clients</h1>{can(user, 'clients.edit') && <Link className="btn" href="/clients/new">Add client</Link>}</div>
      <Table head={['Client', 'Fee', 'Time to pay', 'Replacement cover', 'Open jobs']} count={rows.length} empty="No clients yet.">
        {rows.map((c) => (
          <tr key={c.id}><th scope="row"><Link href={`/clients/${c.id}`}>{c.name}</Link> {!c.approved_on && <Chip tone="due">Not approved</Chip>}</th>
            <td>{feeText(c)}</td><td>{days(c.pay_days)}</td><td>{days(c.cover_days)}</td><td>{c.open}</td></tr>
        ))}
      </Table>
    </div>
  );
}
