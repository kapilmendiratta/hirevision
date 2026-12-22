'use server';
import { redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import { action, read, stop } from '@/lib/forms';
import { today } from '@/lib/dates';

export const saveJob = action('jobs.edit', async (form) => {
  const row = {
    title: read.text(form, 'title', 'the job title', { required: true }),
    openings: read.number(form, 'openings', 'the number of openings', { min: 1, max: 500, whole: true }),
    skills: read.text(form, 'skills', 'the must-have skills', { required: true, max: 500 }),
    experience: read.text(form, 'experience', 'the experience'),
    salary: read.text(form, 'salary', 'the salary range'),
    location: read.text(form, 'location', 'the location'),
    notice: read.text(form, 'notice', 'the notice period'),
    rounds: read.text(form, 'rounds', 'the interview rounds'),
    notes: read.text(form, 'notes', 'the notes', { max: 5000 }),
    recruiter_id: read.id(form, 'recruiter_id'),
    target_on: read.date(form, 'target_on', 'the target date')
  };
  let id;
  if (form.get('id')) {
    id = read.id(form, 'id');
    await sql`update jobs set ${sql(row)} where id = ${id}`;
  } else {
    if (form.get('confirmed') !== 'on') stop('Get the client to confirm the requirement in writing, then tick the box.');
    const [client] = await sql`select id, name, approved_on from clients where id = ${read.id(form, 'client_id')}`;
    if (!client?.approved_on) stop('The owner must approve this client’s contract first.');
    [{ id }] = await sql`insert into jobs ${sql({ ...row, client_id: client.id, confirmed_on: today() })} returning id`;
  }
  redirect(`/pipeline?job=${id}`);
});

export const setJobStatus = action('jobs.edit', async (form) => {
  const status = read.choice(form, 'status', 'the status', ['open', 'closed']);
  await sql`update jobs set status = ${status} where id = ${read.id(form, 'id')}`;
});
