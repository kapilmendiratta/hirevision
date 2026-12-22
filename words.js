import { days } from './dates.js';
import { rupees } from './rules.js';

export const feeText = (c) => (c.fee_type === 'fixed' ? `${rupees(c.fee_value)} fixed` : `${c.fee_value}% of yearly salary`);
export const invoiceText = (c) => (c.invoice_day === 0 ? 'At joining' : `${days(c.invoice_day)} after joining`);
