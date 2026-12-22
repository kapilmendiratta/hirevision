import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { sql } from './db.js';
import { can } from './access.js';

const run = promisify(scrypt);
const COOKIE = 'hirevision_session';
const SESSION_DAYS = 14;
const sha = (v) => createHash('sha256').update(v).digest('hex');

export async function hashPassword(password) {
  const salt = randomBytes(16);
  return `${salt.toString('hex')}:${(await run(password, salt, 64)).toString('hex')}`;
}
async function matches(password, stored) {
  const [salt, hash] = stored.split(':').map((v) => Buffer.from(v, 'hex'));
  return timingSafeEqual(await run(password, salt, 64), hash);
}
// Checked when the email is unknown, so the reply takes the same time either way.
const NOBODY = `${'00'.repeat(16)}:${'00'.repeat(64)}`;

export const sameSecret = (a, b) => timingSafeEqual(Buffer.from(sha(a)), Buffer.from(sha(b)));

export async function tooManyTries(keys) {
  const [row] = await sql`
    select 1 from login_failures where key in ${sql(keys.map((k) => k.key))} and at > now() - interval '15 minutes'
    group by key having count(*) >= (case ${keys.map((k) => sql`when key = ${k.key} then ${k.max}::int`).reduce((a, b) => sql`${a} ${b}`)} end)
    limit 1`;
  return Boolean(row);
}
export async function noteFailure(keys) {
  await sql`insert into login_failures ${sql(keys.map((k) => ({ key: k.key })))}`;
  await sql`delete from login_failures where at < now() - interval '1 day'`;
}
export async function visitorAddress() {
  const h = await headers();
  return (h.get('x-real-ip') || h.get('x-forwarded-for') || 'local').split(',')[0].trim();
}

export async function checkLogin(email, password) {
  const [user] = await sql`select id, pass_hash from users where email = ${email} and active`;
  const ok = await matches(password, user?.pass_hash || NOBODY);
  return ok && user ? user.id : null;
}

export async function startSession(userId) {
  const token = randomBytes(32).toString('base64url');
  const expires = new Date(Date.now() + SESSION_DAYS * 86400000);
  await sql`delete from sessions where expires_at < now()`;
  await sql`insert into sessions ${sql({ token_hash: sha(token), user_id: userId, expires_at: expires })}`;
  (await cookies()).set(COOKIE, token, {
    httpOnly: true, sameSite: 'lax', path: '/', expires,
    secure: process.env.NODE_ENV === 'production'
  });
}
export async function endSession() {
  const jar = await cookies();
  const token = jar.get(COOKIE)?.value;
  if (token) await sql`delete from sessions where token_hash = ${sha(token)}`;
  jar.delete(COOKIE);
}

export const currentUser = cache(async () => {
  const token = (await cookies()).get(COOKIE)?.value;
  if (!token) return null;
  const [user] = await sql`
    select u.id, u.name, u.email, u.roles, u.must_change from sessions s join users u on u.id = s.user_id
    where s.token_hash = ${sha(token)} and s.expires_at > now() and u.active`;
  return user || null;
});

// For pages: sends visitors to the sign-in page and people without the right to Today.
export async function need(right) {
  const user = await currentUser();
  if (!user) redirect('/login');
  if (user.must_change) redirect('/password');
  if (right && !can(user, right)) redirect('/');
  return user;
}
