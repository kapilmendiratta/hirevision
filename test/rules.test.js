import test from 'node:test';
import assert from 'node:assert/strict';
import { addDays, daysBetween, isDate, showDate, today } from '../lib/dates.js';
import { balance, cleanPhone, coverEnd, feeFor, gstOn, isCovered, isGstin, placementState, rupees, sameCompany } from '../lib/rules.js';
import { findColumns, guessFromText, parseCsv, toCandidates } from '../lib/resume.js';
import { can } from '../lib/access.js';

const client = { fee_type: 'percent', fee_value: 8.33, cover_days: 90, cover_restarts: true };

test('dates follow the Indian calendar', () => {
  assert.equal(today(new Date('2026-12-21T18:29:00Z')), '2026-12-21');
  assert.equal(today(new Date('2026-12-21T18:31:00Z')), '2026-12-22');
  assert.equal(addDays('2026-12-22', 90), '2027-03-22');
  assert.equal(daysBetween('2028-02-28', '2028-03-01'), 2);
  assert.equal(showDate('2027-03-02'), '2 Mar 2027');
  assert.ok(!isDate('2026-02-30') && !isDate('x') && isDate('2028-02-29'));
});

test('fee is a percentage of salary or a fixed amount', () => {
  assert.equal(feeFor(client, 600000), 49980);
  assert.equal(feeFor({ fee_type: 'fixed', fee_value: 60000 }, 999), 60000);
});

test('GST splits inside a state and is IGST between states', () => {
  const agency = { rate: 18, agencyGstin: '27ABCDE1234F1Z5' };
  const inside = gstOn(50000, { ...agency, clientGstin: '27AAAAA1111A1Z1' });
  assert.deepEqual(inside.lines.map((l) => [l.name, l.amount]), [['CGST', 4500], ['SGST', 4500]]);
  const outside = gstOn(50000, { ...agency, clientGstin: '33AAAAA1111A1Z1' });
  assert.deepEqual(outside.lines.map((l) => [l.name, l.amount]), [['IGST', 9000]]);
  assert.equal(outside.total, 59000);
  assert.equal(gstOn(50000, { ...agency, clientGstin: '', clientState: '33' }).lines[0].name, 'IGST');
  assert.equal(gstOn(50000, { rate: 18, agencyGstin: '' }).total, 50000);
});

test('cover restarts for a replacement unless the contract says no', () => {
  const first = { cover_end: '2027-03-22' };
  assert.equal(coverEnd(client, '2026-12-22', null), '2027-03-22');
  assert.equal(coverEnd(client, '2027-02-01', first), '2027-05-02');
  assert.equal(coverEnd({ ...client, cover_restarts: false }, '2027-02-01', first), '2027-03-22');
});

test('cover includes its last day and leaves out a job cut by the client', () => {
  const p = { cover_end: '2027-03-22' };
  assert.ok(isCovered(p, '2027-03-22', 'Resigned'));
  assert.ok(!isCovered(p, '2027-03-23', 'Resigned'));
  assert.ok(!isCovered(p, '2027-01-01', 'Job cut by the client'));
});

test('placement state', () => {
  const p = { cover_end: '2027-03-22', left_on: null };
  assert.equal(placementState(p, 'sent', '2027-03-21').text, '1 day of cover left');
  assert.equal(placementState(p, 'sent', '2027-03-23').text, 'Cover over, not paid');
  assert.equal(placementState(p, 'paid', '2027-03-23').text, 'Closed');
});

test('balance counts tax deducted by the client', () => {
  assert.equal(balance(59000, [{ amount: 54000, tds: 5000 }]), 0);
  assert.equal(balance(59000, [{ amount: 20000.5, tds: 0 }]), 38999.5);
});

test('company names, phones, GSTIN and money', () => {
  assert.ok(sameCompany('Meridian Components Pvt. Ltd.', 'MERIDIAN COMPONENTS'));
  assert.ok(!sameCompany('Meridian', 'Meridia Foods') && !sameCompany('', 'Homely'));
  assert.equal(cleanPhone('+91 98200-12345'), '9820012345');
  assert.equal(cleanPhone('09820012345'), '9820012345');
  assert.equal(cleanPhone('9198200123'), '9198200123');
  assert.ok(isGstin('27ABCDE1234F1Z5') && !isGstin('27ABCDE1234'));
  assert.equal(rupees(1234567), '₹12,34,567');
  assert.equal(rupees(10.5), '₹10.50');
});

test('Excel columns are found below a title row', () => {
  const rows = [['Naukri report'], ['Sr', 'Candidate Name', 'Email ID', 'Phone Number', 'Current Location', 'Total Experience', 'Curr. Company name', 'Curr. Company Designation', 'Key Skills'],
    [1, 'Asha Rao', 'asha@example.com', 9820012345, 'Pune', '6 Year(s)', 'Homely', 'Manager', 'retail'], ['', '', '', '']];
  const { row, columns } = findColumns(rows);
  assert.equal(row, 1);
  const [asha, ...rest] = toCandidates(rows, row, columns);
  assert.equal(rest.length, 0);
  assert.deepEqual([asha.name, asha.phone, asha.location, asha.employer, asha.title, asha.experience], ['Asha Rao', '9820012345', 'Pune', 'Homely', 'Manager', '6 Year(s)']);
});

test('CSV with quotes and resume text', () => {
  assert.deepEqual(parseCsv('a,"b, ""c"""\r\n1,2\n'), [['a', 'b, "c"'], ['1', '2']]);
  const g = guessFromText('ASHA RAO\nasha.rao@example.com | +91 98200 12345\n6+ years in retail', 'Naukri_AshaRao[6y_0m].pdf');
  assert.deepEqual(g, { name: 'Asha Rao', email: 'asha.rao@example.com', phone: '+91 98200 12345', experience: '6 years' });
});

test('roles', () => {
  const user = (...roles) => ({ roles });
  assert.ok(can(user('owner'), 'owner') && !can(user('manager'), 'owner'));
  assert.ok(!can(user('recruiter'), 'invoices') && can(user('recruiter', 'accounts'), 'invoices'));
  assert.ok(!can(user('accounts'), 'candidates'));
  assert.throws(() => can(user('owner'), 'typo'));
});
