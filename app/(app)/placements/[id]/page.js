import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { addDays, days, daysBetween, showDate, today } from '@/lib/dates';
import { CHECKIN_DAYS, LEAVING_REASONS, NOT_COVERED, placementState, rupees } from '@/lib/rules';
import { found, invoiceState, pageId, placementRows } from '@/lib/queries';
import { checkIn, correctJoining, recordExit, settleWithoutReplacement } from '@/app/actions/placements';
import { Form } from '@/components/form';
import { Check, Chip, Facts, Field, Id, Select } from '@/components/ui';

export default async function Placement({ params }) {
  const user = await need('placements.view');
  const id = await pageId(params);
  const now = today();
  const p = found(await placementRows(sql`where p.id = ${id}`));
  const [checkins, [job], next, [before]] = await Promise.all([
    sql`select * from checkins where placement_id = ${id} order by day`,
    sql`select id, status from jobs where replaces_id = ${id}`,
    placementRows(sql`where p.replaces_id = ${id}`),
    p.replaces_id ? placementRows(sql`where p.id = ${p.replaces_id}`) : []
  ]);
  const state = placementState(p, p.invoice_status, now);
  const calls = CHECKIN_DAYS.map((d) => ({ d, on: addDays(p.joined_on, d), done: checkins.find((c) => c.day === d) })).filter((c) => c.on <= p.cover_end);
  const due = calls.find((c) => !c.done && c.on <= now);
  const money = can(user, 'invoices');
  const active = !p.left_on;
  return (
    <div className="page">
      <div><Link href="/placements">Back to placements</Link><div className="row"><h1>{p.name}</h1><Chip tone={state.tone}>{state.text}</Chip></div>
        <p className="quiet">{p.title} at {p.client}</p></div>
      {before && <div className="note">Replacement for {before.name}. No new fee was charged.</div>}
      <div className="panel"><Facts items={[
        ['Joined', showDate(p.joined_on)], ['Cover ends', showDate(p.cover_end)], ...(active && p.cover_end >= now ? [['Cover left', days(daysBetween(now, p.cover_end))]] : []),
        ...(p.left_on ? [['Last working day', showDate(p.left_on)], ['Reason', p.left_reason], ['Covered', p.covered ? 'Yes' : 'No']] : []),
        ...(money ? [['Yearly salary', rupees(p.salary)], ...(p.fee ? [['Fee', rupees(p.fee)]] : [])] : [])
      ]} />
        <div className="row">{money && p.invoice_id && <Link className="btn alt" href={`/invoices/${p.invoice_id}`}>Open invoice: {invoiceState({ status: p.invoice_status, send_on: p.send_on, due_on: '9' }, now).text}</Link>}
          {can(user, 'candidates') && <Link href={`/candidates/${p.candidate_id}`}>Candidate profile</Link>}</div></div>

      {p.left_on && <div className="stack">
        {!p.covered && <p>This exit is not covered, so no replacement is due.</p>}
        {p.covered && !p.outcome && <div className="note bad">A free replacement is due to {p.client}. {job && can(user, 'jobs.view') && <Link href={`/pipeline?job=${job.id}`}>Open the replacement job</Link>}</div>}
        {p.outcome === 'replaced' && next[0] && <p>Replaced by <Link href={`/placements/${next[0].id}`}>{next[0].name}</Link>, who joined on {showDate(next[0].joined_on)}.</p>}
        {p.outcome && p.outcome !== 'replaced' && <p>No replacement was found. {{ refund: 'Refund', credit: 'Credit' }[p.outcome] ? `${{ refund: 'Refund', credit: 'Credit' }[p.outcome]}${money ? ` of ${rupees(p.outcome_amount)}` : ''}.` : 'Nothing was due.'} {p.outcome_note}</p>}
        {p.covered && !p.outcome && can(user, 'owner') && <details><summary>No replacement can be found</summary><div className="panel">
          <p>This contract says: {{ refund: 'refund the client', credit: 'give a credit', nothing: 'nothing is due' }[p.if_unfilled]}. It closes the replacement job and cancels an unsent invoice. A refund or credit also needs a credit note from your accountant.</p>
          <Form action={settleWithoutReplacement} submit="Save and close" alt><Id value={id} />
            <Select label="Settle with" name="outcome" defaultValue={p.if_unfilled} options={[['refund', 'Refund'], ['credit', 'Credit'], ['nothing', 'Nothing']]} />
            <Field label="Amount (₹), for a refund or credit" name="outcome_amount" inputMode="decimal" /><Field label="Note" name="outcome_note" /></Form></div></details>}
      </div>}

      <div className="cols">
        <section className="stack"><h2>Check-ins</h2>
          {calls.map((c) => <p key={c.d}><b>Day {c.d}</b>, {showDate(c.on)}: {c.done ? `done on ${showDate(c.done.done_on)}. ${c.done.note}` : active ? (c.on <= now ? 'due' : 'coming up') : 'not done'}</p>)}
          {!calls.length && <p className="quiet">The cover is too short for check-ins.</p>}
          {active && due && can(user, 'candidates') && <Form key={due.d} action={checkIn} submit={`Save day ${due.d} check-in`} alt><Id value={id} /><Id name="day" value={due.d} /><Field label="How is it going, for the candidate and the client?" name="note" /></Form>}
        </section>
        {active && can(user, 'placements.edit') && <div className="panel"><h2>If the candidate leaves</h2>
          <p>Cover applies to a last working day up to {showDate(p.cover_end)}. “{NOT_COVERED}” is not covered.</p>
          <Form action={recordExit} submit="Record exit"><Id value={id} /><Field label="Last working day" name="left_on" type="date" min={p.joined_on} required /><Select label="Reason" name="left_reason" options={LEAVING_REASONS} />
            <Check name="written">I have the last working day and reason in writing</Check></Form>
          <p className="quiet">If it is covered, a free replacement job opens at once.</p></div>}
      </div>
      {active && can(user, 'owner') && <details><summary>Correct the joining date</summary><Form action={correctJoining} submit="Save date" alt><Id value={id} /><Field label="Joining date" name="joined_on" type="date" max={now} defaultValue={p.joined_on} /></Form></details>}
    </div>
  );
}
