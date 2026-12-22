'use server';
import { redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import { action, log, read, stop } from '@/lib/forms';
import { addDays, showDate, today } from '@/lib/dates';
import { CHECKIN_DAYS, coverEnd, isCovered, LEAVING_REASONS, rupees } from '@/lib/rules';

async function take(tx, form) {
  const [p] = await tx`
    select p.*, a.candidate_id, a.job_id, j.client_id, k.name as client
    from placements p join applications a on a.id = p.application_id join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
    where p.id = ${read.id(form, 'id')} for update of p`;
  return p || stop('This placement no longer exists.');
}

export const checkIn = action('candidates', async (form, user) => {
  await sql.begin(async (tx) => {
    const p = await take(tx, form);
    const day = Number(read.choice(form, 'day', 'the check-in', CHECKIN_DAYS.map(String)));
    const note = read.text(form, 'note', 'the note', { max: 1000 });
    await tx`insert into checkins ${tx({ placement_id: p.id, day, done_on: today(), note })} on conflict do nothing`;
    await log(tx, user, { candidate_id: p.candidate_id }, `${p.client}: Day ${day} check-in.${note ? ` ${note}` : ''}`);
  });
});

export const recordExit = action('placements.edit', async (form, user) => {
  const job = await sql.begin(async (tx) => {
    const p = await take(tx, form);
    if (p.left_on) stop('This exit is already recorded.');
    const left_on = read.date(form, 'left_on', 'the last working day');
    const left_reason = read.choice(form, 'left_reason', 'the reason', LEAVING_REASONS);
    if (left_on < p.joined_on) stop('The last working day must be after the joining date.');
    if (form.get('written') !== 'on') stop('Get the last working day and reason in writing, then tick the box.');
    const covered = isCovered(p, left_on, left_reason);
    await tx`update placements set ${tx({ left_on, left_reason, covered })} where id = ${p.id}`;
    await log(tx, user, { candidate_id: p.candidate_id }, `${p.client}: Last working day ${showDate(left_on)}. ${left_reason}.`);
    if (!covered) return null;
    await tx`update invoices set status = 'held' where placement_id = ${p.id} and status = 'open'`;
    const [made] = await tx`
      insert into jobs (client_id, title, openings, skills, experience, salary, location, notice, rounds, notes, recruiter_id, confirmed_on, target_on, replaces_id)
      select client_id, title, 1, skills, experience, salary, location, notice, rounds, notes, recruiter_id, ${today()}, ${addDays(today(), 14)}, ${p.id}
      from jobs where id = ${p.job_id} returning id`;
    return made.id;
  });
  if (job) redirect(`/pipeline?job=${job}`);
});

export const settleWithoutReplacement = action('owner', async (form, user) => {
  await sql.begin(async (tx) => {
    const p = await take(tx, form);
    if (!p.covered || p.outcome) stop('This placement is already settled.');
    const outcome = read.choice(form, 'outcome', 'what the contract says', ['refund', 'credit', 'nothing']);
    const outcome_amount = outcome === 'nothing' ? null : read.number(form, 'outcome_amount', 'the amount', { min: 1 });
    const outcome_note = read.text(form, 'outcome_note', 'the note', { max: 1000 });
    await tx`update placements set ${tx({ outcome, outcome_amount, outcome_note })} where id = ${p.id}`;
    await tx`update jobs set status = 'closed' where replaces_id = ${p.id}`;
    await tx`update invoices set status = 'cancelled' where placement_id = ${p.id} and status = 'held'`;
    await log(tx, user, { candidate_id: p.candidate_id }, `${p.client}: No replacement found. ${outcome === 'nothing' ? 'Nothing is due to the client.' : `${outcome === 'refund' ? 'Refund' : 'Credit'} of ${rupees(outcome_amount)}.`}`);
  });
});

export const correctJoining = action('owner', async (form, user) => {
  await sql.begin(async (tx) => {
    const p = await take(tx, form);
    if (p.left_on) stop('The candidate has already left.');
    const joined_on = read.date(form, 'joined_on', 'the joining date', { past: true });
    const [client] = await tx`select * from clients where id = ${p.client_id}`;
    const [old] = p.replaces_id ? await tx`select * from placements where id = ${p.replaces_id}` : [];
    await tx`update placements set ${tx({ joined_on, cover_end: coverEnd(client, joined_on, old) })} where id = ${p.id}`;
    await tx`update invoices set send_on = ${addDays(joined_on, client.invoice_day)} where placement_id = ${p.id} and status = 'open'`;
    await log(tx, user, { candidate_id: p.candidate_id }, `${p.client}: Joining date corrected to ${showDate(joined_on)}.`);
  });
  return { ok: 'Saved. The cover and invoice dates have moved too.' };
});
