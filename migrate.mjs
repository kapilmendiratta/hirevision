// Applies the SQL files in db/ that this database has not had yet. Runs before every build.
import fs from 'node:fs';
import postgres from 'postgres';

const url = process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL;
if (!url) {
  console.log('No DATABASE_URL yet, so no tables were made. Connect a database, then deploy again.');
  process.exit(0);
}

const sql = postgres(url, { max: 1, onnotice: () => {} });
try {
  await sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(7301)`;
    await tx`create table if not exists migrations (name text primary key, at timestamptz not null default now())`;
    const done = new Set((await tx`select name from migrations`).map((m) => m.name));
    for (const name of fs.readdirSync('db').filter((f) => f.endsWith('.sql')).sort()) {
      if (done.has(name)) continue;
      await tx.unsafe(fs.readFileSync('db/' + name, 'utf8'));
      await tx`insert into migrations (name) values (${name})`;
      console.log('Applied', name);
    }
  });
  console.log('Database is up to date.');
} finally {
  await sql.end();
}
