import { need } from '@/lib/auth';
import { ROLES } from '@/lib/access';
import { sql } from '@/lib/db';
import { STATES } from '@/lib/rules';
import { agency } from '@/lib/queries';
import { addMember, resetPassword, saveAgency, saveMember } from '@/app/actions/account';
import { Form } from '@/components/form';
import { Area, Check, Field, Id, Select } from '@/components/ui';

export const metadata = { title: 'Settings' };

const Roles = ({ has = [] }) => <fieldset className="row">{Object.entries(ROLES).map(([k, label]) => <Check key={k} name="roles" value={k} defaultChecked={has.includes(k)}>{label}</Check>)}</fieldset>;

export default async function Settings() {
  await need('owner');
  const [a, people] = await Promise.all([agency(), sql`select id, name, email, roles, active from users order by active desc, lower(name)`]);
  return (
    <div className="page"><h1>Settings</h1>
      <section className="stack"><h2>Your agency</h2><p className="quiet">These details print on every invoice.</p>
        <Form action={saveAgency} submit="Save agency"><div className="grid">
          <Field label="Agency name" name="name" defaultValue={a.name} required />
          <Field label="GSTIN" name="gstin" defaultValue={a.gstin} hint="Leave empty if you are not registered. No GST is added then." />
          <Select label="State" name="state" defaultValue={a.state} options={[['', 'Taken from the GSTIN'], ...Object.entries(STATES).sort((x, y) => x[1].localeCompare(y[1]))]} />
          <Field label="GST rate, %" name="gst_rate" inputMode="decimal" defaultValue={a.gst_rate} />
          <Field label="Email" name="email" type="email" defaultValue={a.email} />
          <Field label="Phone" name="phone" type="tel" defaultValue={a.phone} />
          <Field label="Invoice number starts with" name="invoice_prefix" defaultValue={a.invoice_prefix} />
          <Field label="Next invoice number" name="next_invoice" type="number" min="1" defaultValue={a.next_invoice} />
          <Area label="Address" name="address" defaultValue={a.address} />
          <Area label="Bank details for payment" name="bank" defaultValue={a.bank} />
        </div></Form></section>
      <section className="stack"><h2>People</h2>
        <p className="quiet">One person can hold several roles. The owner can do everything. An account manager handles clients, requirements and sending CVs. A recruiter handles candidates and interviews. Accounts handles invoices.</p>
        {people.map((p) => <details key={p.id}><summary>{p.name}, {p.active ? p.roles.map((r) => ROLES[r]).join(', ') : 'access removed'}</summary><div className="panel"><p>{p.email}</p>
          <Form action={saveMember} submit="Save access" alt><Id value={p.id} /><Roles has={p.roles} /><Check name="active" defaultChecked={p.active}>Can sign in</Check></Form>
          <Form action={resetPassword} submit="Make a new temporary password" alt><Id value={p.id} /></Form></div></details>)}
        <div className="panel"><h2>Add a person</h2><Form action={addMember} submit="Add person" reset><div className="grid"><Field label="Name" name="name" required /><Field label="Email" name="email" type="email" required /></div><Roles has={['recruiter']} /></Form></div></section>
    </div>
  );
}
