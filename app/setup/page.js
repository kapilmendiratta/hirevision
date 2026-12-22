import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { hasDatabase, sql } from '@/lib/db';
import { setup } from '@/app/actions/account';
import { Form } from '@/components/form';
import { Field } from '@/components/ui';

export const metadata = { title: 'Set up' };

export default async function Setup() {
  await connection();
  if (!hasDatabase || (await sql`select 1 from users limit 1`.catch(() => [1])).length) redirect('/login');
  return (
    <div className="entry"><div><h1>Set up Hirevision</h1><p className="quiet">This makes the owner’s account. It works only once.</p></div>
      {!process.env.SETUP_CODE && <div className="note">Add SETUP_CODE to the project settings on Vercel, then deploy again.</div>}
      <Form action={setup} submit="Create owner account">
        <Field label="Setup code" name="code" type="password" autoComplete="off" hint="The SETUP_CODE value you added on Vercel" required />
        <Field label="Agency name" name="agency" required /><Field label="Your name" name="name" autoComplete="name" required />
        <Field label="Email" name="email" type="email" autoComplete="username" required />
        <Field label="Password, at least 10 characters" name="password" type="password" minLength={10} autoComplete="new-password" required />
        <Field label="Password again" name="again" type="password" autoComplete="new-password" required /></Form></div>
  );
}
