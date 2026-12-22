import postgres from 'postgres';

const url = process.env.DATABASE_URL;
export const hasDatabase = Boolean(url);

const text = (oid) => ({ to: oid, from: [oid], serialize: String, parse: (v) => v });
const number = (oid) => ({ to: oid, from: [oid], serialize: String, parse: Number });

const connect = () =>
  postgres(url || 'postgres://localhost/none', {
    max: 5,
    idle_timeout: 20,
    prepare: false, // The pooled Neon address does not keep prepared statements.
    onnotice: () => {},
    // Dates stay as 'YYYY-MM-DD' text, so no time zone can move them by a day.
    types: { date: text(1082), numeric: number(1700), bigint: number(20) }
  });

export const sql = (globalThis.hirevisionSql ??= connect());
