'use server';
import { redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import { action, log, read, stop } from '@/lib/forms';
import { addDays, showDate, today } from '@/lib/dates';
import { coverEnd, feeFor, rupees, sameCompany } from '@/lib/rules';

// Loads and locks one application, and checks that nobody has moved it on in the meantime.
async function take(tx, form, ...stages) {
  const [a] = await tx`
    select a.*, c.name, c.employer, c.withdrawn_on, j.client_id, j.replaces_id, j.openings, j.status as job_status, k.name as client
    from applications a join candidates c on c.id = a.candidate_id join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
    where a.id = ${read.id(form, 'id')} for update of a`;
  if (!a) stop('This candidate is no longer in the job.');
  if (!stages.includes(a.stage)) stop('Someone has already moved this candidate on. Reload the page.');
  return a;
}
async function change(tx, user, a, values, text) {
  await tx`update applications set ${tx({ ...values, updated_at: new Date() })} where id = ${a.id}`;
  await tx`update candidates set active_at = now() where id = ${a.candidate_id}`;
  await log(tx, user, { candidate_id: a.candidate_id }, `${a.client}: ${text}`);
}
const step = (right, fn) => action(right, (form, user) => sql.begin((tx) => fn(form, user, tx)));
const note = (form, name = 'notes') => { const v = read.text(form, name, 'the notes', { max: 2000 }); return v ? ` ${v}` : ''; };

export const logCall = step('candidates', async (form, user, tx) => {
  const a = await take(tx, form, 'shortlisted');
  const result = read.choice(form, 'result', 'the result of the call', ['Interested', 'Call back later', 'Not interested', 'Not a match']);
  const facts = Object.fromEntries(['current_salary', 'expected_salary', 'notice'].map((f) => [f, read.text(form, f, 'the details')]).filter(([, v]) => v));
  if (Object.keys(facts).length) await tx`update candidates set ${tx(facts)} where id = ${a.candidate_id}`;
  if (result === 'Interested') {
    if (form.get('permission') !== 'on') stop('Ask for the candidate’s permission first, then tick the box.');
    await tx`update candidates set withdrawn_on = null where id = ${a.candidate_id}`;
    await change(tx, user, a, { stage: 'ready', permission_on: today(), next_call_on: null }, `Call: interested, and gave permission to share their details.${note(form)}`);
  } else if (result === 'Call back later') {
    const next = read.date(form, 'next_call_on', 'the date to call back', { future: true });
    await change(tx, user, a, { next_call_on: next }, `Call: asked us to call back on ${showDate(next)}.${note(form)}`);
  } else await change(tx, user, a, { stage: 'closed', next_call_on: null }, `Call: ${result.toLowerCase()}.${note(form)}`);
});

export const sendCv = step('cv.send', async (form, user, tx) => {
  const a = await take(tx, form, 'ready');
  if (a.withdrawn_on || !a.permission_on) stop('This candidate has not given permission to share their details.');
  if (sameCompany(a.employer, a.client)) stop('This CV cannot be sent to the candidate’s current employer.');
  const summary = read.text(form, 'summary', 'the summary', { required: true, max: 3000 });
  await change(tx, user, a, { stage: 'sent', summary, sent_on: today() }, 'CV sent to the client.');
});

export const bookInterview = step('candidates', async (form, user, tx) => {
  const a = await take(tx, form, 'sent', 'interview');
  const [last] = await tx`select round, result from interviews where application_id = ${a.id} order by id desc limit 1`;
  if (last && !last.result) stop('Record the result of the last interview first.');
  const row = {
    application_id: a.id,
    round: !last ? 1 : last.result === 'missed' ? last.round : last.round + 1,
    on_date: read.date(form, 'on_date', 'the interview date', { future: true }),
    at_time: /^\d\d:\d\d$/.test(form.get('at_time')) ? form.get('at_time') : stop('Add the interview time.'),
    mode: read.choice(form, 'mode', 'the type of interview', ['Video call', 'At the office', 'Phone']),
    place: read.text(form, 'place', 'the place or link', { max: 500 })
  };
  await tx`insert into interviews ${tx(row)}`;
  await change(tx, user, a, { stage: 'interview' }, `Interview round ${row.round} booked for ${showDate(row.on_date)} at ${row.at_time}.`);
});

export const interviewResult = step('candidates', async (form, user, tx) => {
  const a = await take(tx, form, 'interview');
  const result = read.choice(form, 'result', 'the result', ['passed', 'rejected', 'missed']);
  const feedback = read.text(form, 'feedback', 'the feedback', { max: 2000 });
  const [row] = await tx`update interviews set result = ${result}, feedback = ${feedback} where application_id = ${a.id} and result is null returning round`;
  if (!row) stop('This result is already recorded. Reload the page.');
  const text = { passed: 'passed', rejected: 'not selected', missed: 'did not attend' }[result];
  await change(tx, user, a, result === 'rejected' ? { stage: 'closed' } : {}, `Interview round ${row.round}: ${text}.${feedback ? ` ${feedback}` : ''}`);
});

export const saveOffer = step('candidates', async (form, user, tx) => {
  const a = await take(tx, form, 'interview');
  const [last] = await tx`select result from interviews where application_id = ${a.id} order by id desc limit 1`;
  if (last?.result !== 'passed') stop('Record that the candidate passed the interview first.');
  const offer_salary = read.number(form, 'offer_salary', 'the offered yearly salary', { min: 1000, max: 1e9 });
  const row = {
    offer_salary,
    offer_on: read.date(form, 'offer_on', 'the date of the offer', { past: true }),
    expected_on: read.date(form, 'expected_on', 'the expected joining date'),
    accepted_on: null, next_call_on: addDays(today(), 2)
  };
  if (row.expected_on < row.offer_on) stop('The joining date must be after the offer date.');
  await change(tx, user, a, { stage: 'offer', ...row }, `Selected. Offer of ${rupees(offer_salary)} a year, joining on ${showDate(row.expected_on)}.`);
});

export const offerCall = step('candidates', async (form, user, tx) => {
  const a = await take(tx, form, 'offer');
  const expected_on = read.date(form, 'expected_on', 'the expected joining date');
  const accepted = !a.accepted_on && form.get('accepted') === 'on';
  const values = { expected_on, next_call_on: addDays(today(), 7), ...(accepted && { accepted_on: today() }) };
  await change(tx, user, a, values, `Call before joining.${accepted ? ' Accepted the offer in writing.' : ''}${expected_on !== a.expected_on ? ` Joining moved to ${showDate(expected_on)}.` : ''}${note(form)}`);
  return { ok: 'Saved. The next call is due in 7 days.' };
});

export const confirmJoining = action('candidates', async (form, user) => {
  const id = await sql.begin(async (tx) => {
    const a = await take(tx, form, 'offer');
    if (!a.accepted_on) stop('Record the candidate’s written acceptance first.');
    if (form.get('confirmed') !== 'on') stop('Get the client’s written confirmation, then tick the box.');
    const joined_on = read.date(form, 'joined_on', 'the joining date', { past: true });
    const [client] = await tx`select * from clients where id = ${a.client_id}`;
    const [old] = a.replaces_id ? await tx`select * from placements where id = ${a.replaces_id} for update` : [];
    if (old && old.outcome) stop('This replacement has already been settled.');
    const [placement] = await tx`insert into placements ${tx({
      application_id: a.id, joined_on, salary: a.offer_salary, replaces_id: old?.id ?? null, cover_end: coverEnd(client, joined_on, old)
    })} returning id`;
    const send_on = addDays(joined_on, client.invoice_day);
    if (old) {
      // No new fee. If the first invoice was never sent, it moves to the replacement.
      await tx`update placements set outcome = 'replaced' where id = ${old.id}`;
      await tx`update invoices set placement_id = ${placement.id}, status = 'open', send_on = ${send_on} where placement_id = ${old.id} and status = 'held'`;
    } else await tx`insert into invoices ${tx({ placement_id: placement.id, fee: feeFor(client, a.offer_salary), send_on })}`;
    await change(tx, user, a, { stage: 'joined', next_call_on: null }, `Joined on ${showDate(joined_on)}.`);
    // They have a job now, so their other open applications stop.
    await tx`update applications set stage = 'closed', next_call_on = null where candidate_id = ${a.candidate_id} and stage not in ('joined', 'closed')`;
    await tx`update jobs j set status = 'filled' where id = ${a.job_id} and openings <= (select count(*) from applications where job_id = j.id and stage = 'joined')`;
    return placement.id;
  });
  redirect(`/placements/${id}`);
});

export const stopApplication = step('candidates', async (form, user, tx) => {
  const a = await take(tx, form, 'shortlisted', 'ready', 'sent', 'interview', 'offer');
  const reason = read.choice(form, 'reason', 'the reason', ['Client said no', 'Candidate withdrew', 'Declined the offer', 'Did not join', 'Job closed']);
  await change(tx, user, a, { stage: 'closed', next_call_on: null }, `${reason}.${note(form)}`);
});

export const reopenApplication = step('candidates', async (form, user, tx) => {
  const a = await take(tx, form, 'closed');
  if (a.job_status !== 'open') stop('This job is not open.');
  await change(tx, user, a, { stage: 'shortlisted', permission_on: null, sent_on: null, accepted_on: null, offer_salary: null, offer_on: null, expected_on: null }, 'Put back on the shortlist.');
});
