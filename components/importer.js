'use client';
import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { checkRows, importCandidates, readResume, uploadResume } from '@/app/actions/candidates';
import { FIELDS, findColumns, parseCsv, toCandidates } from '@/lib/resume';

const MAIN = ['name', 'email', 'phone', 'employer', 'title', 'experience'];
const EMPTY = Object.fromEntries(FIELDS.map(([f]) => [f, '']));
const form = (values) => { const d = new FormData(); Object.entries(values).forEach(([k, v]) => d.append(k, v)); return d; };

export function Importer({ jobs, first }) {
  const router = useRouter();
  const [job, setJob] = useState(jobs.some(([id]) => id === first) ? first : jobs[0][0]);
  const [sheet, setSheet] = useState(null); // The Excel rows, with the heading row and chosen columns
  const [rows, setRows] = useState([]);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  const guard = (label, fn) => async (...args) => {
    setBusy(label); setError('');
    try { await fn(...args); } catch (e) { console.error(e); setError(e.message.startsWith('!') ? e.message.slice(1) : 'That did not work. Check your connection and try again.'); }
    setBusy('');
  };
  const ask = async (action, values) => { const r = await action({}, form(values)); if (r.error) throw new Error(`!${r.error}`); return r; };

  async function check(list, forJob = job) {
    const slim = list.map(({ file, tone, note, add, ...c }) => c);
    const { checks } = await ask(checkRows, { job: forJob, rows: JSON.stringify(slim) });
    setRows(list.map((c, i) => ({ ...c, ...checks[i] })));
  }
  async function useSheet(next) {
    setSheet(next);
    const list = toCandidates(next.rows, next.row, next.columns);
    if (list.length > 500) throw new Error('!This file has more than 500 candidates. Split it into smaller files.');
    if (list.length) await check(list); else setRows([]);
  }

  const onFiles = guard('Reading the files…', async (files) => {
    const list = [...files];
    if (!list.length) return;
    setSheet(null); setRows([]);
    const table = list.find((f) => /\.(xlsx|xls|csv)$/i.test(f.name));
    if (table) {
      if (list.length > 1) throw new Error('!Add one Excel file at a time, without other files.');
      if (/\.xls$/i.test(table.name)) throw new Error('!This is the older .xls format. Open it in Excel, choose Save As, pick .xlsx, then add the new file.');
      let data;
      if (/\.csv$/i.test(table.name)) data = parseCsv(await table.text());
      else {
        const { readSheet } = await import('read-excel-file/browser');
        try { data = await readSheet(table); } catch { throw new Error('!This Excel file could not be opened. Save it again as .xlsx and try once more.'); }
      }
      const { row, columns } = findColumns(data);
      if (!data.length) throw new Error('!This file is empty.');
      return useSheet({ rows: data, row, columns });
    }
    if (list.length > 30) throw new Error('!Add up to 30 resumes at a time.');
    const read = [];
    for (const [i, file] of list.entries()) {
      setBusy(`Reading ${i + 1} of ${list.length}…`);
      if (file.size > 4 * 1024 * 1024) throw new Error(`!${file.name} is over 4 MB. Save a smaller copy and try again.`);
      const { guess } = await ask(readResume, { file });
      read.push({ ...EMPTY, ...guess, file });
    }
    await check(read);
  });

  const save = guard('Saving…', async () => {
    const chosen = rows.filter((r) => r.add);
    if (!chosen.length) throw new Error('!Select at least one candidate.');
    const { ids } = await ask(importCandidates, { job, rows: JSON.stringify(chosen.map(({ file, tone, note, add, ...c }) => c)) });
    const failed = [];
    for (const [i, c] of chosen.entries()) {
      if (!c.file || !ids[i]) continue;
      setBusy(`Saving resume ${i + 1} of ${chosen.length}…`);
      try { await ask(uploadResume, { id: ids[i], file: c.file }); } catch { failed.push(c.name); }
    }
    if (failed.length) {
      setRows([]);
      throw new Error(`!The candidates were added, but these resumes were not saved: ${failed.join(', ')}. Add them on each candidate’s page.`);
    }
    router.push(`/pipeline?job=${job}`);
  });
  const edit = (i, values) => setRows(rows.map((r, n) => (n === i ? { ...r, ...values } : r)));
  const changeJob = guard('Checking…', async (id) => { setJob(id); if (rows.length) await check(rows, id); });
  const setColumn = guard('Checking…', (field, at) => useSheet({ ...sheet, columns: { ...sheet.columns, [field]: at } }));
  const chosen = rows.filter((r) => r.add).length;

  return (
    <div className="stack" aria-busy={Boolean(busy)}>
      <div className="grid" style={{ maxWidth: 860 }}>
        <label className="f">Add to job<select value={job} disabled={Boolean(busy)} onChange={(e) => changeJob(Number(e.target.value))}>{jobs.map(([id, text]) => <option key={id} value={id}>{text}</option>)}</select></label>
        <label className="f">Excel (.xlsx or .csv), or resumes (PDF or Word)<input type="file" multiple accept=".xlsx,.xls,.csv,.pdf,.doc,.docx" disabled={Boolean(busy)} onChange={(e) => { onFiles(e.target.files); }} /></label>
      </div>
      {busy && <p role="status">{busy}</p>}
      {error && <p className="error" role="alert">{error}</p>}
      {sheet && <details open={!rows.length || sheet.columns.name === undefined}><summary>Which column holds what</summary>
        <div className="grid">{FIELDS.map(([f, label]) => (
          <label className="f" key={f}>{label}<select value={sheet.columns[f] ?? -1} disabled={Boolean(busy)} onChange={(e) => setColumn(f, Number(e.target.value))}>
            <option value={-1}>Not in this file</option>{sheet.rows[sheet.row].map((h, i) => h != null && h !== '' && <option key={i} value={i}>{String(h)}</option>)}</select></label>
        ))}</div></details>}
      {rows.length > 0 && <>
        <p><b>{rows.length} {rows.length === 1 ? 'candidate' : 'candidates'} found.</b> Check the details, and correct them here if needed.</p>
        <div className="scroll"><table style={{ minWidth: 1100 }}><thead><tr><th scope="col">Add</th><th scope="col">Check</th>{MAIN.map((f) => <th scope="col" key={f}>{FIELDS.find(([k]) => k === f)[1]}</th>)}</tr></thead><tbody>
          {rows.map((r, i) => (
            <tr key={i}><td><input type="checkbox" aria-label={`Add ${r.name}`} checked={r.add} onChange={(e) => edit(i, { add: e.target.checked })} /></td>
              <td><span className={`chip ${r.tone}`}>{r.note}</span></td>
              {MAIN.map((f) => <td key={f}><input aria-label={`${FIELDS.find(([k]) => k === f)[1]} ${i + 1}`} value={r[f]} onChange={(e) => edit(i, { [f]: e.target.value })} /></td>)}</tr>
          ))}</tbody></table></div>
        <div><button type="button" className="btn" disabled={Boolean(busy)} onClick={save}>Add {chosen} to shortlist</button></div>
      </>}
    </div>
  );
}
