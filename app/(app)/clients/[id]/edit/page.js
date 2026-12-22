import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { found, pageId } from '@/lib/queries';
import { ClientForm } from '@/components/client-form';

export const metadata = { title: 'Edit client' };

export default async function EditClient({ params }) {
  const user = await need('clients.edit');
  const c = found(await sql`select * from clients where id = ${await pageId(params)}`);
  return (
    <div className="page">
      <div><Link href={`/clients/${c.id}`}>Back to {c.name}</Link><h1>Edit client</h1></div>
      <p className="quiet">New terms apply to people who join from now on. Fees already set do not change.</p>
      <ClientForm client={c} owner={can(user, 'owner')} />
    </div>
  );
}
