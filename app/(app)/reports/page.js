import { need } from '@/lib/auth';
import { sql } from '@/lib/db';
import { today } from '@/lib/dates';
import { rupees, STAGES } from '@/lib/rules';
import { Table } from '@/components/ui';

export const metadata = { title: 'Reports' };

const Bars = ({ rows, color }) => {
  const most = Math.max(1, ...rows.map((r) => r.n));
  return rows.map((r) => <div className="measure" key={r.name}><span>{r.name}</span><i style={{ width: `${(100 * r.n) / most}%`, background: color }} /><b>{r.n}</b></div>);
};

export default async function Reports() {
  await need('owner');
  const [stages, people, [n], owing] = await Promise.all([
    sql`select a.stage, count(*)::int as n from applications a join jobs j on j.id = a.job_id where j.status = 'open' group by a.stage`,
    sql`select coalesce(u.name, 'No recruiter') as name, count(*)::int as n from placements p join applications a on a.id = p.application_id join jobs j on j.id = a.job_id left join users u on u.id = j.recruiter_id group by u.id, u.name order by n desc`,
    sql`select (select count(*)::int from jobs where status = 'open') as open, (select count(*)::int from placements) as joined,
      (select count(*)::int from placements where covered) as again,
      (select coalesce(sum(amount), 0)::numeric from payments) as received`,
    sql`select k.name, sum((i.tax->>'total')::numeric - coalesce(p.done, 0))::numeric as due, coalesce(sum((i.tax->>'total')::numeric - coalesce(p.done, 0)) filter (where i.due_on < ${today()}), 0)::numeric as late
      from invoices i join placements pl on pl.id = i.placement_id join applications a on a.id = pl.application_id join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
      left join lateral (select sum(amount + tds) as done from payments where invoice_id = i.id) p on true
      where i.status = 'sent' group by k.id, k.name order by due desc`
  ]);
  const { closed, ...lanes } = STAGES;
  const top = [[n.open, 'open jobs'], [n.joined, 'joinings'], [rupees(owing.reduce((s, o) => s + o.due, 0)), 'invoiced, not paid'], [rupees(n.received), 'received'], [n.joined ? `${Math.round((100 * n.again) / n.joined)}%` : '0%', 'of joinings needed a replacement']];
  return (
    <div className="page"><h1>Reports</h1>
      <div className="kpis">{top.map(([v, label]) => <div className="kpi" key={label}><b>{v}</b>{label}</div>)}</div>
      <div className="cols">
        <section><h2>Candidates in open jobs</h2><Bars rows={Object.entries(lanes).map(([k, s]) => ({ name: s.name, n: stages.find((r) => r.stage === k)?.n || 0 }))} /></section>
        <section><h2>Joinings by recruiter</h2>{people.length ? <Bars rows={people} color="#f2a900" /> : <p className="quiet">No one has joined yet.</p>}</section>
      </div>
      <section className="stack"><h2>Money due by client</h2>
        <Table head={['Client', 'Due', 'Of that, overdue']} count={owing.length} empty="Nothing is due.">{owing.map((o, i) => <tr key={i}><th scope="row">{o.name}</th><td>{rupees(o.due)}</td><td>{rupees(o.late)}</td></tr>)}</Table></section>
    </div>
  );
}
