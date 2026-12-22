import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { ClientForm } from '@/components/client-form';

export const metadata = { title: 'Add client' };

export default async function NewClient() {
  const user = await need('clients.edit');
  return <div className="page"><div><Link href="/clients">Back to clients</Link><h1>Add client</h1></div><ClientForm owner={can(user, 'owner')} /></div>;
}
