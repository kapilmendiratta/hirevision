import './globals.css';

export const metadata = { title: { default: 'Hirevision', template: '%s · Hirevision' }, robots: 'noindex' };
export const viewport = { width: 'device-width', initialScale: 1 };

export default function Layout({ children }) {
  return <html lang="en"><body>{children}</body></html>;
}
