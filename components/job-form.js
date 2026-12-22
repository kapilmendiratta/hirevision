import { saveJob } from '@/app/actions/jobs';
import { addDays, today } from '@/lib/dates';
import { Form } from './form';
import { Area, Check, Field, Id, Select } from './ui';

export function JobForm({ job: j = {}, clients, people, client }) {
  return (
    <Form action={saveJob} submit="Save requirement">
      {j.id && <Id value={j.id} />}
      <div className="grid">
        {clients && <Select label="Client" name="client_id" defaultValue={client} options={clients.map((c) => [c.id, c.name])} />}
        <Field label="Job title" name="title" defaultValue={j.title} required />
        <Field label="Openings" name="openings" type="number" min="1" defaultValue={j.openings ?? 1} />
        <Field label="Must-have skills" name="skills" defaultValue={j.skills} required />
        <Field label="Experience" name="experience" defaultValue={j.experience} placeholder="5 to 8 years" />
        <Field label="Salary range" name="salary" defaultValue={j.salary} placeholder="₹8 to 11 lakh" />
        <Field label="Location" name="location" defaultValue={j.location} />
        <Field label="Longest notice period" name="notice" defaultValue={j.notice} placeholder="30 days" />
        <Field label="Interview rounds" name="rounds" defaultValue={j.rounds} placeholder="2: HR, then sales head" />
        <Select label="Recruiter" name="recruiter_id" defaultValue={j.recruiter_id ?? people[0]?.id} options={people.map((p) => [p.id, p.name])} />
        <Field label="Target date" name="target_on" type="date" defaultValue={j.target_on ?? addDays(today(), 21)} />
      </div>
      <Area label="Job description and notes" name="notes" rows={5} defaultValue={j.notes} />
      {!j.id && <Check name="confirmed">The client has confirmed these details in writing</Check>}
    </Form>
  );
}
