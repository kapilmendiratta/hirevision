import { redirect } from 'next/navigation';
import { connection } from 'next/server';
import { hasDatabase, sql } from '@/lib/db';
import { currentUser } from '@/lib/auth';
import { login } from '@/app/actions/account';
import { Form } from '@/components/form';
import { Field } from '@/components/ui';

export const metadata = { title: 'Sign in' };

export default async function Login() {
  await connection();
  if (!hasDatabase) return <div className="entry"><h1>Connect a database</h1><p>The app is online, but it has no database yet. On Vercel, open this project’s Storage tab, create a Neon database, connect it, then deploy again.</p></div>;
  let ready;
  try { ready = (await sql`select 1 from users limit 1`).length > 0; } catch (e) {
    if (e.code !== '42P01') throw e;
    return <div className="entry"><h1>Deploy once more</h1><p>The database is connected, but its tables are not made yet. On Vercel, open Deployments and choose Redeploy.</p></div>;
  }
  if (!ready) redirect('/setup');
  if (await currentUser()) redirect('/');
  return (
    <div className="entry"><div><h1>Hirevision</h1><p className="quiet">Sign in to continue.</p></div>
      <Form action={login} submit="Sign in"><Field label="Email" name="email" type="email" autoComplete="username" required /><Field label="Password" name="password" type="password" autoComplete="current-password" required /></Form>
      <p className="quiet">Forgot your password? Ask the owner for a new temporary one.</p></div>
  );
}
