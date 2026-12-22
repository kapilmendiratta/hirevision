import Link from 'next/link';
import { need } from '@/lib/auth';
import { can } from '@/lib/access';
import { sql } from '@/lib/db';
import { addDays, showDate, today } from '@/lib/dates';
import { rupees, sameCompany, STAGES } from '@/lib/rules';
import { agency, found, historyOf, pageId } from '@/lib/queries';
import * as act from '@/app/actions/applications';
import { Form } from '@/components/form';
import { Area, Check, Chip, Facts, Field, History, Id, Select } from '@/components/ui';

const mail = (to, subject, body) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
const whatsapp = (phone, body) => `https://wa.me/${phone.length === 10 ? `91${phone}` : phone}?text=${encodeURIComponent(body)}`;

function Contact({ a, subject, body }) {
  return (
    <div className="row">
      {a.email && <a className="btn alt" href={mail(a.email, subject, body)}>Write email</a>}
      {a.phone && <a className="btn alt" href={whatsapp(a.phone, body)} target="_blank" rel="noreferrer">Write WhatsApp</a>}
    </div>
  );
}

export default async function Application({ params }) {
  const user = await need('candidates');
  const id = await pageId(params);
  const a = found(await sql`
    select a.*, c.name, c.email, c.phone, c.title as role, c.employer, c.experience, c.location, c.skills, c.notice, c.current_salary, c.expected_salary, c.withdrawn_on,
      j.title, j.id as job_id, j.status as job_status, j.rounds, k.name as client, k.contact, k.email as client_email, p.id as placement_id
    from applications a join candidates c on c.id = a.candidate_id join jobs j on j.id = a.job_id join clients k on k.id = j.client_id
    left join placements p on p.application_id = a.id where a.id = ${id}`);
  const [files, interviews, history, us] = await Promise.all([
    sql`select id, name from files where candidate_id = ${a.candidate_id} order by id desc`,
    sql`select * from interviews where application_id = ${id} order by id`,
    historyOf('candidate_id', a.candidate_id), agency()
  ]);
  const last = interviews.at(-1);
  const pending = last && !last.result;
  const blocked = sameCompany(a.employer, a.client);
  const summary = a.summary || [`${a.name} has ${a.experience || 'experience'}${a.skills ? ` in ${a.skills}` : ''}.`, a.employer && `Works at ${a.employer}${a.role ? ` as ${a.role}` : ''}.`, a.notice && `Notice period: ${a.notice}.`, a.expected_salary && `Expected salary: ${a.expected_salary}.`].filter(Boolean).join(' ');
  const sign = `\n\nRegards,\n${user.name}\n${us.name}`;
  const cvMail = mail(a.client_email, `${a.name} for ${a.title}`, `Dear ${a.contact || 'team'},\n\nPlease find a candidate for ${a.title}.\n\n${summary}\n\nThe resume is attached. When can you interview them?${sign}`);
  const book = (submit) => (
    <Form key={`book${interviews.length}`} action={act.bookInterview} submit={submit}><Id value={id} />
      <div className="grid"><Field label="Date" name="on_date" type="date" min={today()} required /><Field label="Time (India)" name="at_time" type="time" required /></div>
      <Select label="Type" name="mode" options={['Video call', 'At the office', 'Phone']} />
      <Field label="Address or meeting link" name="place" />
    </Form>
  );
  const stopForm = (reasons) => (
    <details><summary>Not going ahead</summary>
      <Form action={act.stopApplication} submit="Stop this application" alt><Id value={id} /><Select label="Reason" name="reason" options={reasons} /><Area label="Notes" name="notes" rows={2} /></Form></details>
  );

  const panels = {
    shortlisted: () => <>
      <h2>Next: call the candidate</h2>
      {a.phone && <a className="btn alt" href={`tel:${a.phone}`}>Call {a.phone}</a>}
      <Form action={act.logCall} submit="Save call" reset><Id value={id} />
        <Select label="Result of the call" name="result" options={['Interested', 'Call back later', 'Not interested', 'Not a match']} />
        <Field label="Call back on" name="next_call_on" type="date" min={today()} defaultValue={a.next_call_on > today() ? a.next_call_on : addDays(today(), 1)} hint="Used only for “Call back later”" />
        <div className="grid"><Field label="Current salary" name="current_salary" defaultValue={a.current_salary} /><Field label="Expected salary" name="expected_salary" defaultValue={a.expected_salary} /><Field label="Notice period" name="notice" defaultValue={a.notice} /></div>
        <Area label="Notes" name="notes" />
        <Check name="permission">The candidate agreed that we keep their details and send them to {a.client}</Check>
      </Form></>,
    ready: () => !can(user, 'cv.send') ? <><h2>Waiting for the account manager</h2><p>They check the profile and send the CV to {a.client}.</p>{stopForm(['Candidate withdrew', 'Job closed'])}</> : <>
      <h2>Next: send the CV to {a.client}</h2>
      {blocked ? <div className="note bad">This candidate works at {a.client} now. Naukri does not allow their resume to be sent there. If the employer is wrong, <Link href={`/candidates/${a.candidate_id}/edit`}>correct it</Link>.</div> : <>
        <p>1. Open the email, attach the resume and send it from your own mail app.</p>
        <div className="row">{files[0] && <a className="btn alt" href={`/files/${files[0].id}`}>Download resume</a>}<a className="btn alt" href={cvMail}>Write email</a></div>
        <p>2. Record that you sent it. This date is your proof of who introduced the candidate.</p>
        <Form action={act.sendCv} submit="I have sent the CV"><Id value={id} /><Area label="Summary for the client" name="summary" rows={5} defaultValue={summary} /></Form></>}
      {stopForm(['Candidate withdrew', 'Job closed'])}</>,
    sent: () => <><h2>Next: arrange the interview</h2><p>CV sent on {showDate(a.sent_on)}.</p>{book('Book interview')}{stopForm(['Client said no', 'Candidate withdrew', 'Job closed'])}</>,
    interview: () => pending ? <>
      <h2>Next: interview round {last.round}</h2>
      <p>{showDate(last.on_date)} at {last.at_time}, {last.mode.toLowerCase()}.<br />{last.place}</p>
      <Contact a={a} subject={`Interview with ${a.client}`} body={`Dear ${a.name},\n\nYour interview for ${a.title} at ${a.client} is on ${showDate(last.on_date)} at ${last.at_time} (${last.mode.toLowerCase()}).${last.place ? `\n${last.place}` : ''}\n\nPlease reply to confirm.${sign}`} />
      <Form key={last.id} action={act.interviewResult} submit="Save result"><Id value={id} />
        <Select label="Result" name="result" options={[['passed', 'Passed'], ['rejected', 'Not selected'], ['missed', 'Did not attend or was moved']]} />
        <Area label="Client feedback" name="feedback" /></Form>
      {stopForm(['Candidate withdrew', 'Client said no', 'Job closed'])}</> : last?.result === 'missed' ? <><h2>Next: book a new time</h2>{book('Book interview')}{stopForm(['Candidate withdrew', 'Client said no', 'Job closed'])}</> : <>
      <h2>Next: save the offer</h2><p>Round {last?.round} passed. The client issues the offer letter.</p>
      <Form action={act.saveOffer} submit="Selected, save offer"><Id value={id} />
        <Field label="Offered yearly salary (₹)" name="offer_salary" inputMode="numeric" placeholder="950000" required />
        <div className="grid"><Field label="Offer date" name="offer_on" type="date" defaultValue={today()} max={today()} required /><Field label="Expected joining date" name="expected_on" type="date" required /></div></Form>
      <details><summary>Book another round</summary>{book('Book next round')}</details>
      {stopForm(['Client said no', 'Candidate withdrew', 'Job closed'])}</>,
    offer: () => <>
      <h2>Next: {a.accepted_on ? 'confirm the joining' : 'get the offer accepted'}</h2>
      <p>Offer of {rupees(a.offer_salary)} a year on {showDate(a.offer_on)}. {a.accepted_on ? `Accepted on ${showDate(a.accepted_on)}.` : 'Not accepted yet.'} Next call: {showDate(a.next_call_on)}.</p>
      <Form key={`call${a.accepted_on}`} action={act.offerCall} submit="Save call" alt={Boolean(a.accepted_on)} reset><Id value={id} />
        {!a.accepted_on && <Check name="accepted">The candidate has accepted the offer letter in writing</Check>}
        <Field label="Expected joining date" name="expected_on" type="date" defaultValue={a.expected_on} required />
        <Area label="Notes, such as whether they have resigned" name="notes" rows={2} /></Form>
      {a.accepted_on && <Form action={act.confirmJoining} submit="Confirm joining"><Id value={id} />
        <Field label="Actual joining date" name="joined_on" type="date" defaultValue={a.expected_on <= today() ? a.expected_on : ''} max={today()} required />
        <Check name="confirmed">The client confirmed the joining date in writing</Check></Form>}
      {stopForm(['Declined the offer', 'Did not join', 'Client said no', 'Job closed'])}</>,
    joined: () => <><h2>Joined</h2><p>The invoice and replacement cover are now tracked.</p><div><Link className="btn" href={`/placements/${a.placement_id}`}>Open placement</Link></div></>,
    closed: () => <><h2>Not going ahead</h2><p>The history is kept, so you can consider this person for another job.</p>
      <Contact a={a} subject={`Your application for ${a.title}`} body={`Dear ${a.name},\n\nThank you for your time. We are not going ahead for ${a.title} at ${a.client}. We will contact you if another job fits your profile.${sign}`} />
      {a.job_status === 'open' && !a.withdrawn_on && <Form action={act.reopenApplication} submit="Put back on the shortlist" alt><Id value={id} /></Form>}</>
  };
  return (
    <div className="page">
      <div><Link href={`/pipeline?job=${a.job_id}`}>Back to pipeline</Link>
        <div className="row"><h1>{a.name}</h1><Chip tone={a.stage === 'joined' ? 'ok' : a.stage === 'shortlisted' ? 'due' : ''}>{STAGES[a.stage].name}</Chip></div>
        <p className="quiet">For {a.title} at {a.client}</p></div>
      <div className="cols">
        <div className="stack">
          <Facts items={[['Current role', a.role], ['Works at', a.employer], ['Experience', a.experience], ['City', a.location], ['Skills', a.skills], ['Notice period', a.notice], ['Expected salary', a.expected_salary], ['Phone', a.phone], ['Email', a.email], ['Permission to share', a.permission_on ? showDate(a.permission_on) : 'Not yet asked']]} />
          <div className="row"><Link href={`/candidates/${a.candidate_id}`}>Full profile</Link>{files.map((f) => <a key={f.id} href={`/files/${f.id}`}>{f.name}</a>)}</div>
          {interviews.length > 0 && <section><h2>Interviews</h2>{interviews.map((i) => <p key={i.id}>Round {i.round}, {showDate(i.on_date)}: {{ passed: 'passed', rejected: 'not selected', missed: 'did not attend' }[i.result] || 'booked'}{i.feedback && `. ${i.feedback}`}</p>)}</section>}
        </div>
        <div className="panel" key={a.stage}>{panels[a.stage]()}</div>
      </div>
      <History rows={history} />
    </div>
  );
}
