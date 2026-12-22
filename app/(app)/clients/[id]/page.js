import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { days, showDate } from '@/lib/dates';
import { STATES } from '@/lib/rules';
import { feeText, invoiceText } from '@/lib/words';
import { found, historyOf, pageId } from '@/lib/queries';
import { approveClient, uploadContract } from '@/app/actions/clients';
import { Form } from '@/components/form';
import { Chip, Facts, Field, History, Id, Table } from '@/components/ui';

export default async function Client({ params }) {
  const user = await need('clients.view');
  const id = await pageId(params);
  const c = found(await sql`select k.*, u.name as approver from clients k left join users u on u.id = k.approved_by where k.id = ${id}`);
  const [jobs, files, history] = await Promise.all([
    sql`select j.*, (select count(*)::int from applications where job_id = j.id and stage = 'joined') as joined from jobs j where client_id = ${id} order by status = 'open' desc, id desc`,
    sql`select id, name from files where client_id = ${id} order by id desc`,
    historyOf('client_id', id)
  ]);
  const edit = can(user, 'clients.edit');
  return (
    <div className="page">
      <div className="top"><div><Link href="/clients">Back to clients</Link><h1>{c.name}</h1></div>
        {edit && <div className="row"><Link className="btn alt" href={`/clients/${id}/edit`}>Edit</Link>{c.approved_on && <Link className="btn" href={`/jobs/new?client=${id}`}>Add requirement</Link>}</div>}</div>
      {!c.approved_on && <div className="note">The owner has not approved these terms yet. Requirements can be added after that.</div>}
      {!c.approved_on && can(user, 'owner') && <Form action={approveClient} submit="Contract is signed, approve terms"><Id value={id} /></Form>}
      <div className="panel"><h2>Contract terms</h2>
        <Facts items={[
          ['Fee', feeText(c)], ['Invoice', invoiceText(c)], ['Time to pay', days(c.pay_days)], ['Replacement cover', `${days(c.cover_days)} from joining`],
          ['When a replacement joins', c.cover_restarts ? 'Cover starts again' : 'Days left only'],
          ['If no replacement is found', { refund: 'Refund', credit: 'Credit', nothing: 'Nothing due' }[c.if_unfilled]],
          ['Approved', c.approved_on ? `${showDate(c.approved_on)}, ${c.approver}` : 'Not yet']
        ]} /></div>
      <div className="cols">
        <div className="stack">
          <Facts items={[['Contact', c.contact], ['Email', c.email], ['Phone', c.phone], ['GSTIN', c.gstin], ['State', STATES[c.state]]]} />
          <Facts items={[['Billing address', c.address && <span className="pre">{c.address}</span>]]} />
        </div>
        <div className="stack"><h2>Signed contract</h2>
          {files.map((f) => <a key={f.id} href={`/files/${f.id}`}>{f.name}</a>)}
          {!files.length && <p className="quiet">No file yet.</p>}
          {edit && <Form action={uploadContract} submit="Save file" alt reset><Id value={id} /><Field label="PDF or Word, up to 4 MB" name="file" type="file" accept=".pdf,.doc,.docx" required /></Form>}
        </div>
      </div>
      <section className="stack"><h2>Requirements</h2>
        <Table head={['Job', 'Joined', 'Status']} count={jobs.length} empty="No requirements yet.">
          {jobs.map((j) => <tr key={j.id}><th scope="row">{can(user, 'jobs.view') ? <Link href={`/pipeline?job=${j.id}`}>{j.title}</Link> : j.title} {j.replaces_id && <Chip tone="due">Free replacement</Chip>}</th><td>{j.joined} of {j.openings}</td><td>{{ open: 'Open', filled: 'Filled', closed: 'Closed' }[j.status]}</td></tr>)}
        </Table></section>
      <History rows={history} />
    </div>
  );
}
