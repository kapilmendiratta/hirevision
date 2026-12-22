import Link from 'next/link';
import { need } from '@/lib/auth';
import { can, ROLES } from '@/lib/access';
import { logout } from '@/app/actions/account';
import { Nav } from '@/components/nav';

export default async function AppLayout({ children }) {
  const user = await need();
  const items = [
    ['', 'Today'],
    ['clients', 'Clients', 'clients.view'],
    ['jobs', 'Requirements', 'jobs.view'],
    ['candidates', 'Candidates', 'candidates'],
    ['pipeline', 'Pipeline', 'jobs.view'],
    ['interviews', 'Interviews', 'candidates'],
    ['placements', 'Placements', 'placements.view'],
    ['invoices', 'Invoices', 'invoices'],
    ['reports', 'Reports', 'owner'],
    ['settings', 'Settings', 'owner']
  ].filter(([, , right]) => !right || can(user, right)).map(([path, label]) => [path, label]);
  return (
    <div className="app">
      <div className="side">
        <div className="brand">Hirevision</div>
        <Nav items={items} />
        <div className="me">
          <span>{user.name}, {user.roles.map((r) => ROLES[r]).join(', ')}</span>
          <Link href="/password">Change my password</Link>
          <form action={logout}><button>Sign out</button></form>
        </div>
      </div>
      <main>{children}</main>
    </div>
  );
}
