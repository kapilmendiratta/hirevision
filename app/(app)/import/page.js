import Link from 'next/link';
import { need } from '@/lib/auth';
import { jobLabel, openJobs } from '@/lib/queries';
import { Importer } from '@/components/importer';

export const metadata = { title: 'Import resumes' };

export default async function Import({ searchParams }) {
  await need('candidates');
  const jobs = await openJobs();
  return (
    <div className="page">
      <div><Link href="/candidates">Back to candidates</Link><h1>Import resumes</h1>
        <p className="quiet" style={{ maxWidth: '64ch' }}>Search on Naukri.com with your own login and download the resumes or the Excel file. Then add the files here.</p></div>
      {jobs.length ? <Importer jobs={jobs.map((j) => [j.id, jobLabel(j)])} first={Number((await searchParams).job) || jobs[0].id} />
        : <p>Every candidate is linked to a job, so add a requirement first. <Link href="/jobs">Go to requirements</Link></p>}
    </div>
  );
}
