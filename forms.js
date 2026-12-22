import { refresh } from 'next/cache';
import { currentUser } from './auth.js';
import { can } from './access.js';
import { isDate, today } from './dates.js';

// A problem the person can fix. Its message is shown on the form.
export class Problem extends Error {}
export const stop = (message) => { throw new Problem(message); };

// For the forms that work without signing in.
export const open = (fn) => async (_before, form) => {
  try {
    return (await fn(form)) || {};
  } catch (e) {
    if (e instanceof Problem) return { error: e.message };
    throw e;
  }
};

// Wraps every other server action: checks the person's right first, then turns a Problem into a message.
export const action = (right, fn) => async (_before, form) => {
  const user = await currentUser();
  if (!user || user.must_change) return { error: 'Your session has ended. Sign in again.' };
  if (right && !can(user, right)) return { error: 'Your role does not allow this.' };
  try {
    const result = await fn(form, user);
    refresh();
    return result || {};
  } catch (e) {
    if (e instanceof Problem) return { error: e.message };
    throw e;
  }
};

export const read = {
  text(form, name, label, { required = false, max = 200 } = {}) {
    const v = String(form.get(name) ?? '').trim();
    if (required && !v) stop(`Add ${label}.`);
    if (v.length > max) stop(`Keep ${label} under ${max} characters.`);
    return v;
  },
  number(form, name, label, { min = 0, max = 1e10, whole = false } = {}) {
    const raw = String(form.get(name) ?? '').replace(/[,₹\s]/g, '');
    const v = Number(raw);
    if (raw === '' || !Number.isFinite(v)) stop(`Add ${label} as a number.`);
    if (whole && !Number.isInteger(v)) stop(`Use a whole number for ${label}.`);
    if (v < min || v > max) stop(`Check ${label}. It must be between ${min} and ${max.toLocaleString('en-IN')}.`);
    return v;
  },
  date(form, name, label, { required = true, past = false, future = false } = {}) {
    const v = String(form.get(name) ?? '');
    if (!v && !required) return null;
    if (!isDate(v)) stop(`Add ${label}.`);
    if (past && v > today()) stop(`Check ${label}. It cannot be in the future.`);
    if (future && v < today()) stop(`Check ${label}. It cannot be in the past.`);
    return v;
  },
  choice(form, name, label, options) {
    const v = String(form.get(name) ?? '');
    return options.includes(v) ? v : stop(`Choose ${label}.`);
  },
  id(form, name) {
    const v = Number(form.get(name));
    return Number.isInteger(v) && v > 0 && v < 2147483647 ? v : stop('Choose an item from the list.');
  }
};

export const log = (tx, user, about, text) => tx`insert into history ${tx({ user_id: user.id, ...about, text })}`;
