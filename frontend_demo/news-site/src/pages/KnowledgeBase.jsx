import { useEffect, useState } from 'react';
import { getKb } from '../api';

// For students: no sign-in. Shows only the entries the department marked for students or everyone.
export default function KnowledgeBase() {
  const [q, setQ] = useState('');
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const t = setTimeout(() => { getKb(q).then((r) => { setRows(r); setError(''); }).catch((e) => { setError(e.message); setRows([]); }); }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const groups = (rows || []).reduce((m, r) => ({ ...m, [r.category]: [...(m[r.category] || []), r] }), {});

  return (
    <>
      <div className="article-top"><div className="wrap" style={{ paddingBottom: 32 }}>
        <span className="eyebrow">Gannon CIS</span>
        <h1 className="title-2" style={{ marginTop: 8 }}>Student <em>Knowledge Base</em></h1>
        <p style={{ maxWidth: 640 }}>Course prerequisites, schedules, financial aid, degree requirements and admission requirements.</p>
      </div></div>
      <section className="section"><div className="wrap" style={{ maxWidth: 800 }}>
        <label htmlFor="kb-search" style={{ display: 'block', fontWeight: 700, marginBottom: 6 }}>Search</label>
        <input id="kb-search" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="For example: financial aid"
          style={{ width: '100%', padding: '12px 14px', fontSize: 16, border: '1px solid #999', borderRadius: 4, marginBottom: 28 }} />
        {error && <p className="empty">{error}</p>}
        {rows === null && <p>Loading…</p>}
        {rows?.length === 0 && !error && <p className="empty">Nothing matches. Try a different word.</p>}
        {Object.entries(groups).map(([cat, items]) => (
          <div key={cat} style={{ marginBottom: 28 }}>
            <h2 style={{ fontSize: 20, margin: '0 0 8px' }}>{cat}</h2>
            {items.map((e) => (
              <div key={e.id} style={{ borderLeft: '4px solid #97002E', padding: '8px 14px', marginBottom: 10, background: '#faf7f8' }}>
                <b>{e.heading}</b>
                {e.source === 'sample' && <span style={{ marginLeft: 8, fontSize: 12, color: '#8a5a00' }}>(sample text)</span>}
                <p style={{ margin: '4px 0 0', whiteSpace: 'pre-wrap' }}>{e.text}</p>
              </div>
            ))}
          </div>
        ))}
      </div></section>
    </>
  );
}
