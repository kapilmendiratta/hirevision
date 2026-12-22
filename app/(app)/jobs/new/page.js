import Link from 'next/link';
import { need } from '@/lib/auth';
import { sql } from '@/lib/db';
import { recruiters } from '@/lib/queries';
import { JobForm } from '@/components/job-form';

export const metadata = { title: 'Add requirement' };

export default async function NewJob({ searchParams }) {
  await need('jobs.edit');
  const [clients, people] = await Promise.all([sql`select id, name from clients where approved_on is not null order by lower(name)`, recruiters()]);
  return (
    <div className="page">
      <div><Link href="/jobs">Back to requirements</Link><h1>Add requirement</h1></div>
      {clients.length ? <JobForm clients={clients} people={people} client={(await searchParams).client} />
        : <p>Add a client first, and have the owner approve the contract. <Link href="/clients">Go to clients</Link></p>}
    </div>
  );
}
