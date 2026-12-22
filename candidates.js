'use server';
import { redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import { action, log, read, stop } from '@/lib/forms';
import { addDays, today } from '@/lib/dates';
import { cleanEmail, cleanPhone, sameCompany } from '@/lib/rules';
import { FIELDS, guessFromText } from '@/lib/resume';
import { readUpload, textOf } from '@/lib/files';

const LONG = { skills: 1000 };
const tidy = (c) => {
  const row = Object.fromEntries(FIELDS.map(([f]) => [f, String(c?.[f] ?? '').trim().slice(0, LONG[f] || 200)]));
  return { ...row, email: cleanEmail(row.email), phone: cleanPhone(row.phone) };
};

async function openJob(id) {
  const [job] = await sql`select j.id, j.status, c.name as client from jobs j join clients c on c.id = j.client_id where j.id = ${id}`;
  if (job?.status !== 'open') stop('This job is not open.');
  return job;
}
const findSame = (tx, c) => tx`
  select id, name, employer, withdrawn_on from candidates
  where (${c.email} <> '' and lower(email) = ${c.email}) or (${c.phone} <> '' and phone = ${c.phone})
  order by id limit 1`;
function readRows(form) {
  let rows;
  try { rows = JSON.parse(String(form.get('rows'))); } catch { /* handled below */ }
  if (!Array.isArray(rows) || !rows.length) stop('Select at least one candidate.');
  if (rows.length > 500) stop('Add at most 500 candidates at a time.');
  return rows.map(tidy);
}

// Reads one resume and suggests the details. Nothing is saved here.
export const readResume = action('candidates', async (form) => {
  const file = await readUpload(form.get('file'));
  return { guess: guessFromText(await textOf(file), file.name) };
});

export const checkRows = action('candidates', async (form) => {
  const job = await openJob(read.id(form, 'job'));
  const checks = [];
  for (const c of readRows(form)) {
    const [same] = await findSame(sql, c);
    const employer = c.employer || same?.employer || '';
    const [here] = same ? await sql`select 1 from applications where job_id = ${job.id} and candidate_id = ${same.id}` : [];
    if (here) checks.push({ add: false, tone: 'due', note: 'Already in this job' });
    else if (same?.withdrawn_on) checks.push({ add: false, tone: 'bad', note: 'Withdrew permission' });
    else if (sameCompany(employer, job.client)) checks.push({ add: false, tone: 'bad', note: 'Works at this client' });
    else if (same) checks.push({ add: true, tone: 'due', note: `Already in the app as ${same.name}` });
    else checks.push({ add: true, tone: 'ok', note: 'New' });
  }
  return { checks };
});

export const importCandidates = action('candidates', async (form, user) => {
  const job = await openJob(read.id(form, 'job'));
  const rows = readRows(form);
  rows.forEach((c, i) => { if (!c.name) stop(`Add a name for candidate ${i + 1}.`); if (!c.email && !c.phone) stop(`Add a phone or email for ${c.name}.`); });
  let added = 0;
  const ids = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(7303)`; // Two imports at once must not both add the same person.
    const out = [];
    for (const c of rows) {
      let [person] = await findSame(tx, c);
      if (person?.withdrawn_on) { out.push(null); continue; }
      if (!person) [person] = await tx`insert into candidates ${tx(c)} returning id`;
      else {
        // Fill only what is missing, so a file never overwrites details someone has corrected.
        const [old] = await tx`select * from candidates where id = ${person.id}`;
        const extra = Object.fromEntries(Object.entries(c).filter(([k, v]) => v && !old[k]));
        await tx`update candidates set ${tx({ ...extra, active_at: new Date() })} where id = ${person.id}`;
      }
      const made = await tx`
        insert into applications (job_id, candidate_id) values (${job.id}, ${person.id})
        on conflict do nothing returning id`;
      if (made.length) {
        added++;
        await log(tx, user, { candidate_id: person.id }, `Shortlisted for a job at ${job.client}.`);
      }
      out.push(person.id);
    }
    return out;
  });
  return { ids, added };
});

export const uploadResume = action('candidates', async (form, user) => {
  const candidate_id = read.id(form, 'id');
  const file = await readUpload(form.get('file'));
  const [person] = await sql`select 1 from candidates where id = ${candidate_id} and erased_on is null`;
  if (!person) stop('This candidate no longer exists.');
  await sql`insert into files ${sql({ candidate_id, ...file })}`;
  await log(sql, user, { candidate_id }, `Resume added: ${file.name}`);
  return { ok: 'Resume saved.' };
});

export const saveCandidate = action('candidates', async (form, user) => {
  const id = read.id(form, 'id');
  read.text(form, 'name', 'the name', { required: true });
  const row = tidy(Object.fromEntries(form));
  if (!row.email && !row.phone) stop('Add a phone number or an email.');
  const [clash] = await sql`
    select name from candidates where id <> ${id}
    and ((${row.email} <> '' and lower(email) = ${row.email}) or (${row.phone} <> '' and phone = ${row.phone})) limit 1`;
  if (clash) stop(`${clash.name} already has this phone number or email.`);
  await sql`update candidates set ${sql(row)} where id = ${id} and erased_on is null`;
  await log(sql, user, { candidate_id: id }, 'Details corrected.');
  redirect(`/candidates/${id}`);
});

export const withdrawPermission = action('candidates', async (form, user) => {
  const id = read.id(form, 'id');
  await sql.begin(async (tx) => {
    await tx`update candidates set withdrawn_on = ${today()} where id = ${id}`;
    await tx`update applications set stage = 'closed', permission_on = null, next_call_on = null where candidate_id = ${id} and stage not in ('joined', 'closed')`;
    await log(tx, user, { candidate_id: id }, 'Withdrew permission to share details. Every open application was stopped.');
  });
});

// People who were placed keep their name for the invoice record. Everyone else is removed completely.
async function erase(tx, id) {
  const [person] = await tx`select id from candidates where id = ${id} for update`;
  if (!person) return;
  const [busy] = await tx`
    select 1 from placements p join applications a on a.id = p.application_id
    where a.candidate_id = ${id} and p.left_on is null and p.cover_end >= ${today()}`;
  if (busy) stop('This candidate has a placement under cover. Delete their details after the cover ends.');
  const [placed] = await tx`select 1 from placements p join applications a on a.id = p.application_id where a.candidate_id = ${id} limit 1`;
  if (!placed) return void (await tx`delete from candidates where id = ${id}`);
  await tx`delete from files where candidate_id = ${id}`;
  await tx`delete from history where candidate_id = ${id}`;
  await tx`delete from interviews i using applications a where a.id = i.application_id and a.candidate_id = ${id}`;
  await tx`delete from applications a where candidate_id = ${id} and not exists (select 1 from placements p where p.application_id = a.id)`;
  await tx`update applications set summary = '' where candidate_id = ${id}`;
  const blank = Object.fromEntries(FIELDS.filter(([f]) => f !== 'name').map(([f]) => [f, '']));
  await tx`update candidates set ${tx({ ...blank, erased_on: today() })} where id = ${id}`;
}

export const eraseCandidate = action('jobs.edit', async (form) => {
  if (form.get('sure') !== 'on') stop('Tick the box to confirm.');
  const id = read.id(form, 'id');
  await sql.begin((tx) => erase(tx, id));
  redirect('/candidates');
});

export const eraseInactive = action('owner', async (form) => {
  if (form.get('sure') !== 'on') stop('Tick the box to confirm.');
  const old = await sql`${inactive()}`;
  await sql.begin(async (tx) => { for (const { id } of old) await erase(tx, id); });
  redirect('/candidates');
});
const inactive = () => sql`
  select c.id from candidates c where c.erased_on is null and c.active_at < ${addDays(today(), -365)}
  and not exists (select 1 from applications a join placements p on p.application_id = a.id
    where a.candidate_id = c.id and p.left_on is null and p.cover_end >= ${today()})`;

export const addToJob = action('candidates', async (form, user) => {
  const id = read.id(form, 'id');
  const job = await openJob(read.id(form, 'job'));
  const [person] = await sql`select employer, withdrawn_on from candidates where id = ${id} and erased_on is null`;
  if (!person) stop('This candidate no longer exists.');
  if (person.withdrawn_on) stop('This candidate withdrew permission to share their details.');
  if (sameCompany(person.employer, job.client)) stop('This candidate works at that client now.');
  const [made] = await sql`insert into applications (job_id, candidate_id) values (${job.id}, ${id}) on conflict do nothing returning id`;
  if (!made) stop('This candidate is already in that job.');
  await sql`update candidates set active_at = now() where id = ${id}`;
  await log(sql, user, { candidate_id: id }, `Shortlisted for a job at ${job.client}.`);
  redirect(`/applications/${made.id}`);
});
