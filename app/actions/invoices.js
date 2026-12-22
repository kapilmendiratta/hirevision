'use server';
import { sql } from '@/lib/db';
import { action, log, read, stop } from '@/lib/forms';
import { addDays, today } from '@/lib/dates';
import { balance, gstOn, rupees } from '@/lib/rules';

async function take(tx, form, ...states) {
  const [i] = await tx`select * from invoices where id = ${read.id(form, 'id')} for update`;
  if (!i) stop('This invoice no longer exists.');
  if (!states.includes(i.status)) stop('This invoice has already changed. Reload the page.');
  const [about] = await tx`
    select a.candidate_id, c.name as candidate, j.title, k.*, k.id as client_id
    from placements p join applications a on a.id = p.application_id join candidates c on c.id = a.candidate_id
    join jobs j on j.id = a.job_id join clients k on k.id = j.client_id where p.id = ${i.placement_id}`;
  return { ...i, about };
}
const step = (right, fn) => action(right, (form, user) => sql.begin((tx) => fn(form, user, tx)));

// The number, GST split and addresses are fixed when the invoice is sent, so later edits never change it.
export const sendInvoice = step('invoices', async (form, user, tx) => {
  const i = await take(tx, form, 'open');
  if (form.get('checked') !== 'on') stop('Check the invoice, then tick the box.');
  const [agency] = await tx`select * from agency for update`;
  const { about } = i;
  if (!agency.name || !agency.address) stop('The owner must add the agency’s name and address in Settings first.');
  if (!about.address) stop('Add the client’s billing address first.');
  if (agency.gstin && !about.state) stop('Add the client’s GSTIN or state first. It decides the type of GST.');
  const tax = gstOn(i.fee, { rate: agency.gst_rate, agencyGstin: agency.gstin, clientGstin: about.gstin, clientState: about.state });
  const no = agency.invoice_prefix + String(agency.next_invoice).padStart(3, '0');
  if ((await tx`select 1 from invoices where no = ${no}`).length) stop(`Invoice ${no} already exists. The owner can change the next number in Settings.`);
  await tx`update agency set next_invoice = next_invoice + 1`;
  const parties = {
    from: { name: agency.name, address: agency.address, gstin: agency.gstin, state: agency.state, email: agency.email, phone: agency.phone, bank: agency.bank },
    to: { name: about.name, contact: about.contact, address: about.address, gstin: about.gstin, state: about.state },
    candidate: about.candidate, title: about.title
  };
  await tx`update invoices set ${tx({
    status: 'sent', no, sent_on: today(), due_on: addDays(today(), about.pay_days), tax: tx.json(tax), parties: tx.json(parties)
  })} where id = ${i.id}`;
  await log(tx, user, { client_id: about.client_id }, `Invoice ${no} sent for ${rupees(tax.total)}.`);
});

export const changeFee = step('owner', async (form, user, tx) => {
  const i = await take(tx, form, 'open', 'held');
  const fee = read.number(form, 'fee', 'the fee', { min: 1 });
  await tx`update invoices set fee = ${fee} where id = ${i.id}`;
  await log(tx, user, { client_id: i.about.client_id }, `Fee for ${i.about.candidate} changed from ${rupees(i.fee)} to ${rupees(fee)}.`);
  return { ok: 'Saved.' };
});

export const addPayment = step('invoices', async (form, user, tx) => {
  const i = await take(tx, form, 'sent');
  const row = {
    invoice_id: i.id,
    paid_on: read.date(form, 'paid_on', 'the payment date', { past: true }),
    amount: read.number(form, 'amount', 'the amount received'),
    tds: read.number(form, 'tds', 'the tax deducted')
  };
  if (row.amount + row.tds <= 0) stop('Add the amount received.');
  const left = balance(i.tax.total, [...(await tx`select amount, tds from payments where invoice_id = ${i.id}`), row]);
  if (left < -1) stop(`This is ${rupees(-left)} more than the invoice.`);
  await tx`insert into payments ${tx(row)}`;
  if (left < 1) await tx`update invoices set status = 'paid' where id = ${i.id}`;
  await log(tx, user, { client_id: i.about.client_id }, `Payment for ${i.no}: ${rupees(row.amount)} received, ${rupees(row.tds)} tax deducted.`);
  return { ok: left < 1 ? 'Fully paid.' : `Saved. ${rupees(left)} is still due.` };
});

export const cancelInvoice = step('owner', async (form, user, tx) => {
  const i = await take(tx, form, 'sent');
  if (form.get('sure') !== 'on') stop('Tick the box to confirm.');
  if ((await tx`select 1 from payments where invoice_id = ${i.id}`).length) stop('A payment is recorded on this invoice, so it cannot be cancelled.');
  await tx`update invoices set status = 'cancelled' where id = ${i.id}`;
  await tx`insert into invoices ${tx({ placement_id: i.placement_id, fee: i.fee, send_on: today() })}`;
  await log(tx, user, { client_id: i.about.client_id }, `Invoice ${i.no} cancelled. A new draft was made.`);
});
