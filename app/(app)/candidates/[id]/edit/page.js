import Link from 'next/link';
import { need } from '@/lib/auth';
import { sql } from '@/lib/db';
import { FIELDS } from '@/lib/resume';
import { found, pageId } from '@/lib/queries';
import { saveCandidate } from '@/app/actions/candidates';
import { Form } from '@/components/form';
import { Field, Id } from '@/components/ui';

export const metadata = { title: 'Edit candidate' };

export default async function EditCandidate({ params }) {
  await need('candidates');
  const c = found(await sql`select * from candidates where id = ${await pageId(params)} and erased_on is null`);
  return (
    <div className="page"><div><Link href={`/candidates/${c.id}`}>Back to {c.name}</Link><h1>Edit candidate</h1></div>
      <Form action={saveCandidate} submit="Save"><Id value={c.id} /><div className="grid">{FIELDS.map(([f, label]) => <Field key={f} label={label} name={f} defaultValue={c[f]} />)}</div></Form></div>
  );
}
