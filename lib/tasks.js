import { sql } from './db.js';
import { can } from './access.js';
import { addDays, days, daysBetween, showDate, today } from './dates.js';
import { CHECKIN_DAYS, rupees } from './rules.js';
import { invoiceRows, placementRows } from './queries.js';

// Everything that needs action, worked out from the dates each time the page opens.
export async function tasksFor(user) {
  const now = today();
  const tasks = [];
  const add = (rank, when, tone, what, href) => tasks.push({ rank, when, tone, what, href });
  const runs = can(user, 'jobs.edit');
  // A recruiter sees their own jobs. An account manager or owner sees every job.
  const mine = (row) => runs || row.recruiter_id === user.id;

  if (can(user, 'candidates')) {
    const apps = await sql`
      select a.*, c.name, j.title, j.recruiter_id, k.name as client, i.on_date, i.at_time, i.result
      from applications a join candidates c on c.id = a.candidate_id join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
      left join lateral (select * from interviews where application_id = a.id order by id desc limit 1) i on true
      where a.stage not in ('joined', 'closed') and (j.status = 'open' or a.stage = 'offer') order by a.updated_at`;
    for (const a of apps.filter(mine)) {
      const href = `/applications/${a.id}`;
      const late = (d) => (d < now ? [1, `Late by ${days(daysBetween(d, now))}`, 'bad'] : [2, 'Today', 'due']);
      if (a.stage === 'shortlisted' && (!a.next_call_on || a.next_call_on <= now)) add(...(a.next_call_on ? late(a.next_call_on) : [5, 'To call', '']), `Call ${a.name} about ${a.title}, ${a.client}`, href);
      if (a.stage === 'ready' && can(user, 'cv.send')) add(4, 'To send', '', `Send the CV of ${a.name} to ${a.client}`, href);
      if (a.stage === 'sent' && addDays(a.sent_on, 2) <= now) add(4, `Sent ${showDate(a.sent_on)}`, '', `Ask ${a.client} about ${a.name}`, href);
      if (a.stage === 'interview') {
        if (a.result) add(3, 'To do', '', a.result === 'missed' ? `Book a new interview time for ${a.name}, ${a.client}` : `Book the next round or save the offer for ${a.name}, ${a.client}`, href);
        else if (a.on_date < now) add(1, showDate(a.on_date), 'bad', `Add the interview result for ${a.name}, ${a.client}`, href);
        else if (a.on_date === now) add(2, `Today, ${a.at_time}`, 'due', `Interview: ${a.name}, ${a.client}`, href);
        else if (a.on_date === addDays(now, 1)) add(3, `Tomorrow, ${a.at_time}`, '', `Remind ${a.name} about the interview at ${a.client}`, href);
      }
      if (a.stage === 'offer') {
        if (a.expected_on <= now) add(...late(a.expected_on), `Confirm that ${a.name} joined ${a.client}`, href);
        else if (a.next_call_on <= now) add(...late(a.next_call_on), a.accepted_on ? `Weekly call with ${a.name} before joining ${a.client}` : `Ask ${a.name} to accept the offer from ${a.client}`, href);
      }
    }
    const done = new Set((await sql`select placement_id, day from checkins`).map((c) => `${c.placement_id}/${c.day}`));
    for (const p of (await placementRows(sql`where p.left_on is null and p.cover_end >= ${now}`)).filter(mine)) {
      const day = CHECKIN_DAYS.filter((d) => addDays(p.joined_on, d) <= now && addDays(p.joined_on, d) <= p.cover_end).at(-1);
      if (day && !done.has(`${p.id}/${day}`)) add(3, `Day ${day}`, 'due', `Check in with ${p.name} and ${p.client}`, `/placements/${p.id}`);
    }
  }
  if (can(user, 'jobs.edit')) {
    const waiting = await sql`
      select j.*, k.name as client, old.name as leaver from jobs j join clients k on k.id = j.client_id
      join placements p on p.id = j.replaces_id join applications a on a.id = p.application_id join candidates old on old.id = a.candidate_id
      where j.status = 'open'`;
    for (const j of waiting) add(2, 'Replacement', 'bad', `Find a free replacement for ${j.leaver} at ${j.client}`, `/pipeline?job=${j.id}`);
  }
  if (can(user, 'invoices')) {
    for (const i of await invoiceRows(sql`where i.status in ('open', 'sent')`)) {
      const href = `/invoices/${i.id}`;
      if (i.status === 'open' && i.send_on <= now) add(2, 'To send', 'due', `Send the invoice for ${i.candidate} to ${i.client}`, href);
      if (i.status === 'sent') {
        const left = daysBetween(now, i.due_on);
        const what = `Ask ${i.client} to pay ${rupees(i.tax.total - i.settled)}, invoice ${i.no}`;
        if (left < 0) add(1, `Overdue ${days(-left)}`, 'bad', what, href);
        else if (left <= 3) add(3, left ? `Due in ${days(left)}` : 'Due today', 'due', what, href);
      }
    }
  }
  if (can(user, 'owner')) {
    for (const c of await sql`select id, name from clients where approved_on is null`) add(2, 'To approve', 'due', `Approve the contract terms of ${c.name}`, `/clients/${c.id}`);
    const [{ n }] = await sql`select count(*)::int as n from candidates where erased_on is null and active_at < ${addDays(now, -365)}`;
    if (n) add(6, 'Privacy', '', `Review ${n} ${n === 1 ? 'candidate' : 'candidates'} with no activity for 12 months`, '/candidates?old=1');
  }
  return tasks.sort((a, b) => a.rank - b.rank);
}
