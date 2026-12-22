// The agency's business rules. No database or page code here, so they are easy to test.
import { addDays, daysBetween } from './dates.js';

export const STAGES = {
  shortlisted: { name: 'Shortlisted', next: 'Call' },
  ready: { name: 'Ready to send', next: 'Send CV' },
  sent: { name: 'With client', next: 'Book interview' },
  interview: { name: 'Interview', next: 'Add result' },
  offer: { name: 'Offer', next: 'Confirm joining' },
  joined: { name: 'Joined', next: 'View placement' },
  closed: { name: 'Not going ahead', next: '' }
};
export const LEAVING_REASONS = ['Resigned', 'Stopped coming to work', 'Let go for performance', 'Job cut by the client'];
export const NOT_COVERED = 'Job cut by the client';
export const CHECKIN_DAYS = [30, 60, 85];

const paise = (n) => Math.round((n + Number.EPSILON) * 100) / 100;

export const feeFor = (client, salary) =>
  paise(client.fee_type === 'fixed' ? client.fee_value : (salary * client.fee_value) / 100);

// GST is split into CGST and SGST inside one state, and is IGST between states.
export function gstOn(fee, { rate, agencyGstin, agencyState, clientGstin, clientState }) {
  if (!agencyGstin) return { rate: 0, lines: [], tax: 0, total: fee };
  const from = agencyGstin.slice(0, 2);
  const to = clientGstin ? clientGstin.slice(0, 2) : clientState;
  const same = to ? from === to : true;
  const lines = same
    ? [['CGST', rate / 2], ['SGST', rate / 2]].map(([name, r]) => ({ name, rate: r, amount: paise((fee * r) / 100) }))
    : [{ name: 'IGST', rate, amount: paise((fee * rate) / 100) }];
  const tax = paise(lines.reduce((sum, l) => sum + l.amount, 0));
  return { rate, lines, tax, total: paise(fee + tax) };
}

export const balance = (total, payments) =>
  paise(total - payments.reduce((sum, p) => sum + p.amount + p.tds, 0));

// A replacement starts a new cover period, unless the client's contract says otherwise.
export const coverEnd = (client, joinedOn, replaced) =>
  replaced && !client.cover_restarts ? replaced.cover_end : addDays(joinedOn, client.cover_days);

export const isCovered = (placement, lastDay, reason) =>
  reason !== NOT_COVERED && lastDay <= placement.cover_end;

export function placementState(p, invoiceStatus, today) {
  if (p.left_on) {
    if (p.outcome === 'replaced') return { text: 'Replaced', tone: '' };
    if (p.covered && !p.outcome) return { text: 'Replacement needed', tone: 'bad' };
    return { text: 'Left', tone: '' };
  }
  const left = daysBetween(today, p.cover_end);
  if (left < 0) {
    const settled = !invoiceStatus || invoiceStatus === 'paid' || invoiceStatus === 'cancelled';
    return settled ? { text: 'Closed', tone: 'ok' } : { text: 'Cover over, not paid', tone: 'due' };
  }
  return { text: left === 0 ? 'Cover ends today' : `${left} ${left === 1 ? 'day' : 'days'} of cover left`, tone: left <= 5 ? 'due' : 'ok' };
}

// 'Meridian Components Pvt. Ltd.' and 'meridian components' are the same company.
const company = (name) =>
  (name || '').toLowerCase().replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\b(pvt|private|ltd|limited|llp|inc|india|the|co|company|corp|corporation)\b/g, ' ')
    .replace(/\s+/g, ' ').trim();
export function sameCompany(a, b) {
  const x = company(a), y = company(b);
  if (!x || !y) return false;
  return x === y || ` ${x} `.includes(` ${y} `) || ` ${y} `.includes(` ${x} `);
}

export const cleanEmail = (v) => (v || '').trim().toLowerCase();
// Keeps the last 10 digits of an Indian number, so +91 and a leading 0 do not hide a duplicate.
export function cleanPhone(v) {
  const digits = String(v ?? '').replace(/\D/g, '');
  return digits.length > 10 && /^(0|91|091|0091)/.test(digits) ? digits.slice(-10) : digits;
}
export const rupees = (n) =>
  '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 });

export const isGstin = (v) => /^\d{2}[A-Z]{5}\d{4}[A-Z][A-Z0-9]Z[A-Z0-9]$/.test(v);
export const STATES = {
  '01': 'Jammu and Kashmir', '02': 'Himachal Pradesh', '03': 'Punjab', '04': 'Chandigarh', '05': 'Uttarakhand',
  '06': 'Haryana', '07': 'Delhi', '08': 'Rajasthan', '09': 'Uttar Pradesh', '10': 'Bihar', '11': 'Sikkim',
  '12': 'Arunachal Pradesh', '13': 'Nagaland', '14': 'Manipur', '15': 'Mizoram', '16': 'Tripura', '17': 'Meghalaya',
  '18': 'Assam', '19': 'West Bengal', '20': 'Jharkhand', '21': 'Odisha', '22': 'Chhattisgarh', '23': 'Madhya Pradesh',
  '24': 'Gujarat', '26': 'Dadra and Nagar Haveli and Daman and Diu', '27': 'Maharashtra', '29': 'Karnataka', '30': 'Goa',
  '31': 'Lakshadweep', '32': 'Kerala', '33': 'Tamil Nadu', '34': 'Puducherry', '35': 'Andaman and Nicobar Islands',
  '36': 'Telangana', '37': 'Andhra Pradesh', '38': 'Ladakh'
};
