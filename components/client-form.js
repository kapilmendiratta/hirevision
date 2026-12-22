import { saveClient } from '@/app/actions/clients';
import { STATES } from '@/lib/rules';
import { Form } from './form';
import { Area, Check, Field, Id, Select } from './ui';

export function ClientForm({ client: c = {}, owner }) {
  return (
    <Form action={saveClient} submit="Save client">
      {c.id && <Id value={c.id} />}
      <fieldset><legend>Company</legend><div className="grid">
        <Field label="Company name" name="name" defaultValue={c.name} required />
        <Field label="Contact person" name="contact" defaultValue={c.contact} />
        <Field label="Email" name="email" type="email" defaultValue={c.email} />
        <Field label="Phone" name="phone" type="tel" defaultValue={c.phone} />
        <Field label="GSTIN" name="gstin" defaultValue={c.gstin} hint="Needed on the invoice if they are registered" />
        <Select label="State" name="state" defaultValue={c.state} options={[['', 'Taken from the GSTIN'], ...Object.entries(STATES).sort((a, b) => a[1].localeCompare(b[1]))]} />
        <Area label="Billing address" name="address" defaultValue={c.address} />
      </div></fieldset>
      <fieldset><legend>Contract terms</legend><div className="grid">
        <Select label="Fee is set as" name="fee_type" defaultValue={c.fee_type} options={[['percent', '% of yearly salary'], ['fixed', 'Fixed amount in ₹']]} />
        <Field label="Fee (% or ₹)" name="fee_value" inputMode="decimal" defaultValue={c.fee_value} required />
        <Field label="Raise the invoice, days after joining" name="invoice_day" type="number" min="0" defaultValue={c.invoice_day ?? 0} hint="0 means on the joining date" />
        <Field label="Days the client has to pay" name="pay_days" type="number" min="0" defaultValue={c.pay_days ?? 30} />
        <Field label="Replacement cover, days from joining" name="cover_days" type="number" min="0" defaultValue={c.cover_days ?? 90} />
        <Select label="When a replacement joins" name="cover_restarts" defaultValue={c.cover_restarts === false ? 'no' : 'yes'} options={[['yes', 'The cover starts again'], ['no', 'Only the days left are covered']]} />
        <Select label="If no replacement is found" name="if_unfilled" defaultValue={c.if_unfilled ?? 'nothing'} options={[['refund', 'Refund the client'], ['credit', 'Give a credit'], ['nothing', 'Nothing is due']]} />
      </div></fieldset>
      {owner ? <Check name="approve" defaultChecked={Boolean(c.approved_on)}>The contract is signed and I approve these terms</Check>
        : <p className="quiet">The owner approves the terms before the first requirement. Changing the terms asks for approval again.</p>}
    </Form>
  );
}
