import { showDate } from '@/lib/dates';

export const Chip = ({ tone = '', children }) => <span className={`chip ${tone}`}>{children}</span>;
export const Field = ({ label, hint, ...input }) => (
  <label className="f">{label}<input {...input} />{hint && <small>{hint}</small>}</label>
);
export const Area = ({ label, hint, rows = 3, ...input }) => (
  <label className="f">{label}<textarea rows={rows} {...input} />{hint && <small>{hint}</small>}</label>
);
// Options are [value, text] pairs or plain strings.
export const Select = ({ label, hint, options, ...input }) => (
  <label className="f">{label}
    <select {...input}>{options.map((o) => { const [v, text] = [o].flat(); return <option key={v} value={v}>{text ?? v}</option>; })}</select>
    {hint && <small>{hint}</small>}
  </label>
);
export const Check = ({ children, ...input }) => <label className="ck"><input type="checkbox" {...input} /><span>{children}</span></label>;
export const Id = ({ value, name = 'id' }) => <input type="hidden" name={name} value={value} />;
export const Facts = ({ items }) => (
  <dl className="facts">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v || 'Not added'}</dd></div>)}</dl>
);
export const Table = ({ head, children, empty, count, narrow }) =>
  count === 0 ? <p className="quiet">{empty}</p> : (
    <div className={narrow ? '' : 'scroll'}><table><thead><tr>{head.map((h, i) => <th key={i} scope="col">{h}</th>)}</tr></thead><tbody>{children}</tbody></table></div>
  );
export const History = ({ rows }) => (
  <section><h2 style={{ marginBottom: 8 }}>History</h2>
    <div className="history">{rows.map((h) => <div key={h.id}><time dateTime={h.day}>{showDate(h.day)}</time><span>{h.text}{h.who && <span className="quiet"> {h.who}</span>}</span></div>)}</div>
    {!rows.length && <p className="quiet">Nothing yet.</p>}
  </section>
);
