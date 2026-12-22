import { notFound } from 'next/navigation';
import { sql } from './db.js';

// Page addresses carry ids as text. Anything that is not a sensible id is a missing page.
export const pageId = async (params) => {
  const n = Number((await params).id);
  return Number.isInteger(n) && n > 0 && n < 2147483647 ? n : notFound();
};
export const found = (rows) => rows[0] || notFound();

export const historyOf = (field, id) => sql`
  select h.id, h.text, u.name as who, to_char(h.at at time zone 'Asia/Kolkata', 'YYYY-MM-DD') as day
  from history h left join users u on u.id = h.user_id where ${sql(field)} = ${id} order by h.at desc, h.id desc limit 200`;

export const agency = async () => (await sql`select * from agency`)[0];
export const recruiters = () => sql`
  select id, name from users where active and roles && array['recruiter', 'manager', 'owner'] order by name`;
export const openJobs = () => sql`
  select j.id, j.title, k.name as client, j.replaces_id from jobs j join clients k on k.id = j.client_id
  where j.status = 'open' order by j.replaces_id is null, j.target_on nulls last, j.id`;
export const jobLabel = (j) => `${j.title}, ${j.client}${j.replaces_id ? ' (replacement)' : ''}`;

export const placementRows = (where = sql``) => sql`
  select p.*, c.name, c.id as candidate_id, c.phone, j.title, j.id as job_id, j.recruiter_id, k.name as client, k.id as client_id, k.cover_days, k.if_unfilled,
    i.id as invoice_id, i.status as invoice_status, i.fee, i.send_on
  from placements p join applications a on a.id = p.application_id join candidates c on c.id = a.candidate_id
  join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
  left join invoices i on i.placement_id = p.id and i.status <> 'cancelled'
  ${where} order by p.joined_on desc, p.id desc`;

export const invoiceRows = (where = sql``) => sql`
  select i.*, c.name as candidate, j.title, p.joined_on, p.salary, p.left_on, k.name as client, k.id as client_id, k.email as client_email, k.contact,
    k.address, k.gstin, k.state, k.pay_days, k.fee_type, k.fee_value,
    coalesce((select sum(amount + tds) from payments where invoice_id = i.id), 0)::numeric as settled
  from invoices i join placements p on p.id = i.placement_id join applications a on a.id = p.application_id
  join candidates c on c.id = a.candidate_id join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
  ${where} order by coalesce(i.sent_on, i.send_on) desc, i.id desc`;

export function invoiceState(i, today) {
  if (i.status === 'open') return i.send_on <= today ? { text: 'Draft, ready to send', tone: 'due' } : { text: 'Not due yet', tone: '' };
  if (i.status === 'held') return { text: 'On hold', tone: 'due' };
  if (i.status === 'paid') return { text: 'Paid', tone: 'ok' };
  if (i.status === 'cancelled') return { text: 'Cancelled', tone: '' };
  return i.due_on < today ? { text: 'Overdue', tone: 'bad' } : { text: 'Sent', tone: '' };
}
