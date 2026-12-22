// Guesses candidate details from Naukri's Excel columns or a resume's text. The recruiter checks them before saving.
export const FIELDS = [
  ['name', 'Name', /^(candidate |applicant )?(full )?name$|name of (the )?candidate/],
  ['email', 'Email', /e-?mail/],
  ['phone', 'Phone', /phone|mobile|contact (no|number)/],
  ['title', 'Current role', /designation|current role|job title|current title/],
  ['employer', 'Works at', /(current|curr) ?(company|employer|organi[sz]ation)( name)?$|^(company|employer)( name)?$/],
  ['experience', 'Experience', /total exp|^(work )?exp(erience)?( |$)|years of exp/],
  ['location', 'City', /(current|curr) ?(location|city)|^(location|city)$/],
  ['skills', 'Skills', /key ?skills|^skills?|skill set/],
  ['notice', 'Notice period', /notice|availability/],
  ['current_salary', 'Current salary', /(current|curr|annual) ?(salary|ctc)|^(salary|ctc)$/],
  ['expected_salary', 'Expected salary', /expected ?(salary|ctc)/]
];

const heading = (v) => String(v ?? '').toLowerCase().replace(/[^a-z0-9- ]/g, ' ').replace(/\s+/g, ' ').trim();

// Finds the heading row (reports often start with a title) and which column holds each field.
export function findColumns(rows) {
  let best = { score: 0, row: 0, columns: {} };
  rows.slice(0, 15).forEach((cells, row) => {
    const columns = {};
    for (const [field, , pattern] of FIELDS) {
      const at = cells.findIndex((c, i) => pattern.test(heading(c)) && !Object.values(columns).includes(i));
      if (at >= 0) columns[field] = at;
    }
    const score = Object.keys(columns).length;
    if (score > best.score) best = { score, row, columns };
  });
  return best;
}

const cell = (v) => (v instanceof Date ? v.toISOString().slice(0, 10) : String(v ?? '')).trim().slice(0, 500);
export const toCandidates = (rows, headingRow, columns) =>
  rows.slice(headingRow + 1)
    .map((cells) => Object.fromEntries(FIELDS.map(([f]) => [f, columns[f] >= 0 ? cell(cells[columns[f]]) : ''])))
    .filter((c) => c.name || c.email || c.phone);

export function parseCsv(text) {
  const rows = [[]];
  let value = '', quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (quoted) {
      if (c === '"' && s[i + 1] === '"') { value += '"'; i++; }
      else if (c === '"') quoted = false;
      else value += c;
    } else if (c === '"') quoted = true;
    else if (c === ',') { rows.at(-1).push(value); value = ''; }
    else if (c === '\n') { rows.at(-1).push(value.replace(/\r$/, '')); value = ''; rows.push([]); }
    else value += c;
  }
  rows.at(-1).push(value);
  return rows.filter((r) => r.some((v) => v.trim()));
}

export function guessFromText(text, fileName) {
  const email = text.match(/[\w.+-]+@[\w-]+(\.[\w-]+)+/)?.[0] || '';
  const phone = text.match(/(?:\+?91[\s-]?|\b0)?[6-9]\d(?:[\s-]?\d){8}\b/)?.[0] || '';
  const experience = text.match(/(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)/i)?.[1];
  const fromFile = fileName.replace(/\.\w+$/, '').replace(/naukri|resume|cv|\[.*?\]|\(.*?\)|\d+[ymd]?/gi, ' ')
    .replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim();
  const line = text.split(/\n/).map((l) => l.trim()).find((l) => /^[A-Za-z][A-Za-z.' ]{2,40}$/.test(l) && !/resume|curriculum|vitae|profile|contact/i.test(l));
  return { name: fromFile.length > 2 ? fromFile : line || '', email, phone, experience: experience ? `${experience} years` : '' };
}
