'use server';
import { randomBytes } from 'node:crypto';
import { redirect } from 'next/navigation';
import { hasDatabase, sql } from '@/lib/db';
import { action, open, read, stop } from '@/lib/forms';
import { ROLES } from '@/lib/access';
import { checkLogin, currentUser, endSession, hashPassword, noteFailure, sameSecret, startSession, tooManyTries, visitorAddress } from '@/lib/auth';
import { cleanEmail, isGstin, STATES } from '@/lib/rules';

const WAIT = 'Too many tries. Wait 15 minutes and try again.';

function newPassword(form) {
  const password = String(form.get('password') ?? '');
  if (password.length < 10 || password.length > 200) stop('Use a password of at least 10 characters.');
  if (password !== String(form.get('again') ?? '')) stop('The two passwords are not the same.');
  return password;
}
function readEmail(form) {
  const email = cleanEmail(read.text(form, 'email', 'the email address', { required: true }));
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ? email : stop('Check the email address.');
}

export const setup = open(async (form) => {
  if (!hasDatabase) stop('Connect the database first.');
  const keys = [{ key: `setup ${await visitorAddress()}`, max: 10 }];
  if (await tooManyTries(keys)) stop(WAIT);
  if (!process.env.SETUP_CODE) stop('Add SETUP_CODE to the project settings on Vercel, then deploy again.');
  if (!sameSecret(String(form.get('code') ?? '').trim(), process.env.SETUP_CODE.trim())) {
    await noteFailure(keys);
    stop('That setup code is not right.');
  }
  const agency = read.text(form, 'agency', 'the agency name', { required: true });
  const user = { name: read.text(form, 'name', 'your name', { required: true }), email: readEmail(form), roles: ['owner'] };
  user.pass_hash = await hashPassword(newPassword(form));
  const id = await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(7302)`;
    if ((await tx`select 1 from users limit 1`).length) stop('The app is already set up. Sign in instead.');
    await tx`update agency set name = ${agency}`;
    return (await tx`insert into users ${tx(user)} returning id`)[0].id;
  });
  await startSession(id);
  redirect('/');
});

export const login = open(async (form) => {
  const email = cleanEmail(String(form.get('email') ?? '')).slice(0, 200);
  const keys = [{ key: `email ${email}`, max: 8 }, { key: `from ${await visitorAddress()}`, max: 40 }];
  if (await tooManyTries(keys)) stop(WAIT);
  const id = await checkLogin(email, String(form.get('password') ?? '').slice(0, 200));
  if (!id) {
    await noteFailure(keys);
    stop('The email or password is not right.');
  }
  await startSession(id);
  redirect('/');
});

export async function logout() {
  await endSession();
  redirect('/login');
}

export const changePassword = open(async (form) => {
  const user = await currentUser();
  if (!user) stop('Your session has ended. Sign in again.');
  const keys = [{ key: `email ${user.email}`, max: 8 }];
  if (await tooManyTries(keys)) stop(WAIT);
  if ((await checkLogin(user.email, String(form.get('old') ?? ''))) !== user.id) {
    await noteFailure(keys);
    stop('Your current password is not right.');
  }
  const pass_hash = await hashPassword(newPassword(form));
  await sql`update users set pass_hash = ${pass_hash}, must_change = false where id = ${user.id}`;
  await sql`delete from sessions where user_id = ${user.id}`;
  await startSession(user.id);
  redirect('/');
});

const readRoles = (form) => {
  const roles = form.getAll('roles').filter((r) => ROLES[r]);
  return roles.length ? roles : stop('Choose at least one role.');
};
const temporary = () => randomBytes(9).toString('base64url');

export const addMember = action('owner', async (form) => {
  const user = { name: read.text(form, 'name', 'the name', { required: true }), email: readEmail(form), roles: readRoles(form), must_change: true };
  const password = temporary();
  user.pass_hash = await hashPassword(password);
  const added = await sql`insert into users ${sql(user)} on conflict (email) do nothing returning id`;
  if (!added.length) stop('Someone already uses that email address.');
  return { ok: `${user.name} can sign in with ${user.email} and the temporary password ${password}. Copy it now, because it is shown only once.` };
});

export const saveMember = action('owner', async (form, me) => {
  const id = read.id(form, 'id');
  const roles = readRoles(form);
  const active = form.get('active') === 'on';
  if (id === me.id && (!active || !roles.includes('owner'))) stop('You cannot remove your own owner access.');
  await sql`update users set roles = ${roles}, active = ${active} where id = ${id}`;
  if (!active) await sql`delete from sessions where user_id = ${id}`;
  return { ok: 'Saved.' };
});

export const resetPassword = action('owner', async (form, me) => {
  const id = read.id(form, 'id');
  if (id === me.id) stop('Use "Change my password" for your own account.');
  const password = temporary();
  await sql`update users set pass_hash = ${await hashPassword(password)}, must_change = true where id = ${id}`;
  await sql`delete from sessions where user_id = ${id}`;
  return { ok: `The new temporary password is ${password}. Copy it now, because it is shown only once.` };
});

export const saveAgency = action('owner', async (form) => {
  const gstin = read.text(form, 'gstin', 'the GSTIN').toUpperCase();
  if (gstin && !isGstin(gstin)) stop('Check the GSTIN. It has 15 letters and numbers.');
  const prefix = read.text(form, 'invoice_prefix', 'the invoice prefix', { max: 10 });
  if (!/^[A-Za-z0-9/-]*$/.test(prefix)) stop('Use only letters, numbers, - and / in the invoice prefix.');
  const row = {
    name: read.text(form, 'name', 'the agency name', { required: true }),
    address: read.text(form, 'address', 'the address', { max: 500 }),
    state: gstin ? gstin.slice(0, 2) : read.choice(form, 'state', 'the state', ['', ...Object.keys(STATES)]),
    gstin,
    email: read.text(form, 'email', 'the email'),
    phone: read.text(form, 'phone', 'the phone number'),
    bank: read.text(form, 'bank', 'the bank details', { max: 500 }),
    invoice_prefix: prefix,
    next_invoice: read.number(form, 'next_invoice', 'the next invoice number', { min: 1, max: 999999, whole: true }),
    gst_rate: read.number(form, 'gst_rate', 'the GST rate', { max: 50 })
  };
  const [clash] = await sql`select no from invoices where no = ${prefix + String(row.next_invoice).padStart(3, '0')}`;
  if (clash) stop(`Invoice ${clash.no} already exists. Use a higher next number.`);
  await sql`update agency set ${sql(row)}`;
  return { ok: 'Saved.' };
});
