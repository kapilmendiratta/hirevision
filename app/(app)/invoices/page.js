import Link from 'next/link';
import { need } from '@/lib/auth';
import { showDate, today } from '@/lib/dates';
import { rupees } from '@/lib/rules';
import { invoiceRows, invoiceState } from '@/lib/queries';
import { Chip, Table } from '@/components/ui';

export const metadata = { title: 'Invoices' };

export default async function Invoices() {
  await need('invoices');
  const now = today();
  const rows = await invoiceRows();
  return (
    <div className="page"><h1>Invoices</h1>
      <Table head={['Client', 'Candidate', 'Number', 'Amount', 'Still due', 'Pay by', 'Status']} count={rows.length} empty="An invoice draft appears here when a candidate joins.">
        {rows.map((i) => {
          const s = invoiceState(i, now);
          return (
            <tr key={i.id}><th scope="row"><Link href={`/invoices/${i.id}`}>{i.client}</Link></th><td>{i.candidate}</td><td>{i.no}</td>
              <td>{i.tax ? rupees(i.tax.total) : `${rupees(i.fee)} + GST`}</td><td>{i.status === 'sent' ? rupees(i.tax.total - i.settled) : ''}</td>
              <td>{i.due_on ? showDate(i.due_on) : ''}</td><td><Chip tone={s.tone}>{s.text}</Chip></td></tr>
          );
        })}
      </Table></div>
  );
}
