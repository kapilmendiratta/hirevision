import Link from 'next/link';
import { need } from '@/lib/auth';
import { daysBetween, showDate, today } from '@/lib/dates';
import { placementState } from '@/lib/rules';
import { placementRows } from '@/lib/queries';
import { Chip } from '@/components/ui';

export const metadata = { title: 'Placements' };

export default async function Placements() {
  await need('placements.view');
  const now = today();
  const rows = await placementRows();
  return (
    <div className="page"><h1>Placements</h1>
      {!rows.length && <p className="quiet">No one has joined yet.</p>}
      {rows.map((p) => {
        const s = placementState(p, p.invoice_status, now);
        const share = Math.max(0, Math.min(100, (100 * daysBetween(p.joined_on, now)) / Math.max(1, daysBetween(p.joined_on, p.cover_end))));
        return (
          <div className="box" key={p.id}>
            <div className="top"><span><Link href={`/placements/${p.id}`} style={{ fontSize: 20 }}>{p.name}</Link>, {p.title} at {p.client}</span><Chip tone={s.tone}>{s.text}</Chip></div>
            {!p.left_on && <div className="bar" aria-hidden="true"><i style={{ width: `${share}%` }} /></div>}
            <div className="top quiet"><span>Joined {showDate(p.joined_on)}</span>{p.left_on ? <span>Left {showDate(p.left_on)}</span> : <span>Cover ends {showDate(p.cover_end)}</span>}</div>
          </div>
        );
      })}</div>
  );
}
