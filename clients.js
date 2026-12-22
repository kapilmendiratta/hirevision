'use server';
import { redirect } from 'next/navigation';
import { sql } from '@/lib/db';
import { action, log, read, stop } from '@/lib/forms';
import { can } from '@/lib/access';
import { today } from '@/lib/dates';
import { isGstin, STATES } from '@/lib/rules';
import { readUpload } from '@/lib/files';

const TERMS = ['fee_type', 'fee_value', 'invoice_day', 'pay_days', 'cover_days', 'cover_restarts', 'if_unfilled'];

export const saveClient = action('clients.edit', async (form, user) => {
  const gstin = read.text(form, 'gstin', 'the GSTIN').toUpperCase();
  if (gstin && !isGstin(gstin)) stop('Check the GSTIN. It has 15 letters and numbers.');
  const fee_type = read.choice(form, 'fee_type', 'how the fee is set', ['percent', 'fixed']);
  const row = {
    name: read.text(form, 'name', 'the company name', { required: true }),
    contact: read.text(form, 'contact', 'the contact person'),
    email: read.text(form, 'email', 'the email'),
    phone: read.text(form, 'phone', 'the phone number'),
    address: read.text(form, 'address', 'the billing address', { max: 500 }),
    gstin,
    state: gstin ? gstin.slice(0, 2) : read.choice(form, 'state', 'the state', ['', ...Object.keys(STATES)]),
    fee_type,
    fee_value: read.number(form, 'fee_value', 'the fee', { min: 0.01, max: fee_type === 'percent' ? 100 : 1e8 }),
    invoice_day: read.number(form, 'invoice_day', 'the invoice day', { max: 365, whole: true }),
    pay_days: read.number(form, 'pay_days', 'the days to pay', { max: 365, whole: true }),
    cover_days: read.number(form, 'cover_days', 'the days of cover', { max: 730, whole: true }),
    cover_restarts: read.choice(form, 'cover_restarts', 'the cover for a replacement', ['yes', 'no']) === 'yes',
    if_unfilled: read.choice(form, 'if_unfilled', 'what happens if no replacement is found', ['refund', 'credit', 'nothing'])
  };
  const approval = can(user, 'owner') && form.get('approve') === 'on' ? { approved_by: user.id, approved_on: today() } : null;
  const id = await sql.begin(async (tx) => {
    if (!form.get('id')) {
      const [made] = await tx`insert into clients ${tx({ ...row, ...approval })} returning id`;
      await log(tx, user, { client_id: made.id }, 'Client added.');
      return made.id;
    }
    const [old] = await tx`select * from clients where id = ${read.id(form, 'id')} for update`;
    if (!old) stop('This client no longer exists.');
    const changed = TERMS.some((t) => old[t] !== row[t]);
    const reset = changed && !approval ? { approved_by: null, approved_on: null } : approval;
    await tx`update clients set ${tx({ ...row, ...reset })} where id = ${old.id}`;
    await log(tx, user, { client_id: old.id }, changed ? 'Contract terms changed.' : 'Client details changed.');
    return old.id;
  });
  redirect(`/clients/${id}`);
});

export const approveClient = action('owner', async (form, user) => {
  const id = read.id(form, 'id');
  await sql`update clients set approved_by = ${user.id}, approved_on = ${today()} where id = ${id}`;
  await log(sql, user, { client_id: id }, 'Contract terms approved.');
});

export const uploadContract = action('clients.edit', async (form, user) => {
  const client_id = read.id(form, 'id');
  const file = await readUpload(form.get('file'));
  await sql`insert into files ${sql({ client_id, ...file })}`;
  await log(sql, user, { client_id }, `Contract file added: ${file.name}`);
  return { ok: 'File saved.' };
});
