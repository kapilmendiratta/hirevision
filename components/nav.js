'use client';
import Link from 'next/link';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';

const PARENT = { applications: 'candidates', import: 'candidates' };

export function Nav({ items }) {
  const first = usePathname().split('/')[1];
  const here = PARENT[first] || first;
  // On a phone the pages are one scrolling row, so bring the current one into view.
  const row = useRef(null);
  useEffect(() => {
    const on = row.current?.querySelector('.on');
    if (on) row.current.scrollLeft = on.offsetLeft - 60;
  }, [here]);
  return (
    <nav ref={row} className="nav" aria-label="Pages">
      {items.map(([path, label, count]) => (
        <Link key={path} href={`/${path}`} className={here === path ? 'on' : ''} aria-current={here === path ? 'page' : undefined}>
          <span>{label}</span>{count > 0 && <span>{count}</span>}
        </Link>
      ))}
    </nav>
  );
}

export const Print = () => <button type="button" className="btn alt" onClick={() => window.print()}>Print or save as PDF</button>;

export function Pick({ label, name, value, options }) {
  return (
    <form><label className="f">{label}
      <select name={name} defaultValue={value} key={value} onChange={(e) => e.target.form.requestSubmit()}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select></label>
    </form>
  );
}
