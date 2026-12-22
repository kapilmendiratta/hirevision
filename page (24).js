import Link from 'next/link';
import { redirect } from 'next/navigation';
import { currentUser } from '@/lib/auth';
import { changePassword } from '@/app/actions/account';
import { Form } from '@/components/form';
import { Field } from '@/components/ui';

export const metadata = { title: 'Change password' };

export default async function Password() {
  const user = await currentUser();
  if (!user) redirect('/login');
  return (
    <div className="entry"><div>{!user.must_change && <Link href="/">Back to Today</Link>}<h1>Change password</h1>{user.must_change && <p className="quiet">Choose your own password to continue.</p>}</div>
      <Form action={changePassword} submit="Save password">
        <Field label={user.must_change ? 'Temporary password' : 'Current password'} name="old" type="password" autoComplete="current-password" required />
        <Field label="New password, at least 10 characters" name="password" type="password" minLength={10} autoComplete="new-password" required />
        <Field label="New password again" name="again" type="password" autoComplete="new-password" required /></Form></div>
  );
}
