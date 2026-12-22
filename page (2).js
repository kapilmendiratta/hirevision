import Link from 'next/link';
import { need } from '@/lib/auth';
import { sql } from '@/lib/db';
import { found, pageId, recruiters } from '@/lib/queries';
import { setJobStatus } from '@/app/actions/jobs';
import { Form } from '@/components/form';
import { JobForm } from '@/components/job-form';
import { Id } from '@/components/ui';

export const metadata = { title: 'Edit requirement' };

export default async function EditJob({ params }) {
  await need('jobs.edit');
  const id = await pageId(params);
  const [rows, people] = await Promise.all([sql`select j.*, k.name as client from jobs j join clients k on k.id = j.client_id where j.id = ${id}`, recruiters()]);
  const job = found(rows);
  const open = job.status === 'open';
  return (
    <div className="page">
      <div><Link href={`/pipeline?job=${id}`}>Back to pipeline</Link><h1>Edit requirement</h1><p className="quiet">{job.client}</p></div>
      <JobForm job={job} people={people} />
      <div className="panel"><h2>{open ? 'Close this job' : 'Open this job again'}</h2>
        <p>{open ? 'Closing stops new candidates and reminders. Everything stays on record.' : `This job is ${job.status}.`}</p>
        <Form key={job.status} action={setJobStatus} submit={open ? 'Close job' : 'Open job'} alt><Id value={id} /><Id name="status" value={open ? 'closed' : 'open'} /></Form></div>
    </div>
  );
}
