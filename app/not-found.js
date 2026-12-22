import Link from 'next/link';

export default function NotFound() {
  return <div className="entry"><h1>Page not found</h1><p>It may have been deleted. <Link href="/">Go to Today</Link></p></div>;
}
