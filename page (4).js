import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { days, showDate, today } from '@/lib/dates';
import { gstOn, rupees, STATES } from '@/lib/rules';
import { feeText } from '@/lib/words';
import { agency, found, invoiceRows, invoiceState, pageId } from '@/lib/queries';
import { addPayment, cancelInvoice, changeFee, sendInvoice } from '@/app/actions/invoices';
import { Form } from '@/components/form';
import { Print } from '@/components/nav';
import { Check, Chip, Field, Id } from '@/components/ui';

const Party = ({ p }) => <p className="pre"><b>{p.name}</b>{p.address && `\n${p.address}`}{p.gstin && `\nGSTIN ${p.gstin}`}{p.state && `\nState: ${STATES[p.state]} (${p.state})`}</p>;

export default async function Invoice({ params }) {
  const user = await need('invoices');
  const id = await pageId(params);
  const now = today();
  const i = found(await invoiceRows(sql`where i.id = ${id}`));
  const [us, payments] = await Promise.all([agency(), sql`select * from payments where invoice_id = ${id} order by paid_on, id`]);
  const s = invoiceState(i, now);
  const draft = i.status === 'open' || i.status === 'held';
  const tax = i.tax || gstOn(i.fee, { rate: us.gst_rate, agencyGstin: us.gstin, clientGstin: i.gstin, clientState: i.state });
  const from = i.parties?.from || us;
  const to = i.parties?.to || { name: i.client, address: i.address, gstin: i.gstin, state: i.state };
  const due = tax.total - i.settled;
  const gaps = [!us.address && ['Add your agency’s address', '/settings'], !i.address && ['Add the client’s billing address', `/clients/${i.client_id}/edit`], us.gstin && !i.state && ['Add the client’s GSTIN or state', `/clients/${i.client_id}/edit`]].filter(Boolean);
  const mail = `mailto:${encodeURIComponent(i.client_email)}?subject=${encodeURIComponent(`Invoice ${i.no} from ${from.name}`)}&body=${encodeURIComponent(`Dear ${i.contact || 'team'},\n\nPlease find invoice ${i.no} for ${rupees(tax.total)}, for the placement of ${i.candidate}. Payment is due by ${showDate(i.due_on)}.\n\nRegards,\n${user.name}\n${from.name}`)}`;
  return (
    <div className="page">
      <div className="noprint"><Link href="/invoices">Back to invoices</Link><div className="row"><h1>{i.no ? `Invoice ${i.no}` : 'Invoice draft'}</h1><Chip tone={s.tone}>{s.text}</Chip></div></div>
      <div className="cols">
        <article className="paper" style={{ flexGrow: 2 }}>
          <div className="top" style={{ alignItems: 'start' }}><Party p={from} />
            <p><b style={{ fontSize: 22 }}>{draft ? 'Draft' : from.gstin ? 'Tax invoice' : 'Invoice'}</b><br />{i.no && <>No. {i.no}<br /></>}{i.sent_on && <>Date: {showDate(i.sent_on)}<br />Pay by: {showDate(i.due_on)}</>}</p></div>
          <div><p className="quiet">Bill to</p><Party p={to} /></div>
          <table><thead><tr><th scope="col">Service</th><th scope="col">SAC</th><th scope="col" className="num">Amount</th></tr></thead>
            <tbody><tr><th scope="row">Placement of {i.parties?.candidate || i.candidate}, {i.parties?.title || i.title}<br /><span className="quiet" style={{ fontWeight: 400 }}>Joined {showDate(i.joined_on)}</span></th><td>998512</td><td className="num">{rupees(i.fee)}</td></tr>
              {tax.lines.map((l) => <tr key={l.name}><td colSpan={2}>{l.name} {l.rate}%</td><td className="num">{rupees(l.amount)}</td></tr>)}
              <tr><th scope="row" colSpan={2} style={{ fontSize: 20 }}>Total</th><td className="num" style={{ fontSize: 20, fontWeight: 700 }}>{rupees(tax.total)}</td></tr></tbody></table>
          {from.bank && <div><p className="quiet">Pay to</p><p className="pre">{from.bank}</p></div>}
          {(from.email || from.phone) && <p className="quiet">{[from.email, from.phone].filter(Boolean).join(', ')}</p>}
        </article>
        <div className="panel noprint">
          {i.status === 'held' && <><h2>On hold</h2><p>The candidate left before the invoice was sent. It waits until the replacement joins.</p></>}
          {i.status === 'cancelled' && <><h2>Cancelled</h2><p>Nothing is due on this invoice.</p></>}
          {i.status === 'open' && <>
            <h2>{i.send_on <= now ? 'Check and send' : `Send on ${showDate(i.send_on)}`}</h2>
            <p>Fee: {feeText(i)}, on a salary of {rupees(i.salary)}. The client then has {days(i.pay_days)} to pay.</p>
            {!us.gstin && <p className="quiet">No GST is added, because your agency has no GSTIN in Settings.</p>}
            {i.left_on && <p className="note">The candidate left on {showDate(i.left_on)}, and the exit was not covered. Check that the fee is still due.</p>}
            {gaps.map(([text, href]) => <div className="note" key={text}><Link href={href}>{text}</Link></div>)}
            {!gaps.length && <Form action={sendInvoice} submit="Give it a number and send"><Id value={id} /><Check name="checked">The names, fee and GST are right</Check></Form>}</>}
          {i.no && i.status !== 'cancelled' && <><p>Save it as a PDF, then attach it to the email.</p><div className="row"><Print />{i.status === 'sent' && <a className="btn alt" href={mail}>Write email</a>}</div></>}
          {i.status === 'sent' && <>
            <h2>Record payment</h2><p>{rupees(due)} is due by {showDate(i.due_on)}.</p>
            <Form action={addPayment} submit="Save payment" reset><Id value={id} />
              <Field label="Payment date" name="paid_on" type="date" defaultValue={now} max={now} required />
              <Field label="Amount received (₹)" name="amount" inputMode="decimal" required />
              <Field label="Tax deducted by the client, TDS (₹)" name="tds" inputMode="decimal" defaultValue="0" hint="Counts as paid, so a short payment is not shown as due" /></Form></>}
          {payments.length > 0 && <section><h2>Payments</h2>{payments.map((p) => <p key={p.id}>{showDate(p.paid_on)}: {rupees(p.amount)} received{p.tds > 0 && `, ${rupees(p.tds)} tax deducted`}</p>)}</section>}
          {can(user, 'owner') && draft && <details><summary>Change the fee</summary><Form action={changeFee} submit="Save fee" alt><Id value={id} /><Field label="Fee before GST (₹)" name="fee" inputMode="decimal" defaultValue={i.fee} /></Form></details>}
          {can(user, 'owner') && i.status === 'sent' && !payments.length && <details><summary>Cancel this invoice</summary><Form action={cancelInvoice} submit="Cancel and make a new draft" alt><Id value={id} /><Check name="sure">Cancel {i.no}. Its number is not used again.</Check></Form></details>}
          <Link href={`/placements/${i.placement_id}`}>Open placement</Link>
        </div>
      </div>
    </div>
  );
}
