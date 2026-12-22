import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { showDate, today } from '@/lib/dates';
import { rupees } from '@/lib/rules';
import { tasksFor } from '@/lib/tasks';
import { Chip, Table } from '@/components/ui';

export const metadata = { title: 'Today' };

export default async function Today() {
  const user = await need();
  const now = today();
  const [tasks, [n]] = await Promise.all([tasksFor(user), sql`
    select
      (select coalesce(sum(greatest(0, j.openings - (select count(*) from applications a where a.job_id = j.id and a.stage = 'joined'))), 0)::int from jobs j where status = 'open') as openings,
      (select count(*)::int from interviews where result is null and on_date >= ${now}) as interviews,
      (select count(*)::int from placements where left_on is null and cover_end >= ${now}) as covered,
      (select coalesce(sum((tax->>'total')::numeric - coalesce((select sum(amount + tds) from payments where invoice_id = i.id), 0)), 0)::numeric from invoices i where status = 'sent') as owed`]);
  const kpis = [
    [n.openings, 'positions to fill', '/jobs', 'jobs.view'],
    [n.interviews, 'interviews booked', '/interviews', 'candidates'],
    [n.covered, 'placements under cover', '/placements', 'placements.view'],
    [rupees(n.owed), 'invoiced, not paid', '/invoices', 'invoices']
  ].filter((k) => can(user, k[3]));
  return (
    <div className="page">
      <div><h1>Today</h1><p className="quiet">{showDate(now)}. {tasks.length === 1 ? '1 thing needs' : `${tasks.length} things need`} action.</p></div>
      <div className="kpis">{kpis.map(([v, label, href]) => <Link key={label} href={href} className={`kpi ${href === '/invoices' ? 'due' : ''}`}><b>{v}</b>{label}</Link>)}</div>
      <Table narrow head={['When', 'What to do']} count={tasks.length} empty={can(user, 'clients.edit') ? 'Nothing is due. To start, add a client, then a requirement.' : 'Nothing is due.'}>
        {tasks.map((t, i) => <tr key={i}><td><Chip tone={t.tone}>{t.when}</Chip></td><th scope="row"><Link href={t.href}>{t.what}</Link></th></tr>)}
      </Table>
    </div>
  );
}
