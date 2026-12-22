import { currentUser } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { mimeOf } from '@/lib/files';
import { log } from '@/lib/forms';

const missing = () => new Response('File not found', { status: 404 });

export async function GET(_request, { params }) {
  const user = await currentUser();
  const id = Number((await params).id);
  if (!user || user.must_change || !Number.isInteger(id) || id < 1 || id > 2147483647) return missing();
  const [file] = await sql`select candidate_id, client_id, name, data from files where id = ${id}`;
  if (!file || !can(user, file.candidate_id ? 'candidates' : 'clients.view')) return missing();
  const about = file.candidate_id ? { candidate_id: file.candidate_id } : { client_id: file.client_id };
  await log(sql, user, about, `Downloaded ${file.name}`);
  return new Response(file.data, {
    headers: {
      'Content-Type': mimeOf(file.name),
      'Content-Disposition': `attachment; filename="${file.name.replace(/[^\x20-\x7e]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.name)}`,
      'Cache-Control': 'private, no-store'
    }
  });
}
