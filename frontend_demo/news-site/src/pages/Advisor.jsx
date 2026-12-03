import { useEffect, useRef, useState } from 'react';
import { askAdvisor } from '../api';

const STARTERS = [
  'I am a junior. Which courses can I take next?',
  'What are the prerequisites for CIS 480?',
  'What do I need to apply for financial aid?',
];

// Ask the CIS advisor assistant. It answers only from the department knowledge base.
export default function Advisor() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy]);

  const send = async (question) => {
    const q = question.trim();
    if (!q || busy) return;
    const next = [...messages, { role: 'user', content: q }];
    setMessages(next); setText(''); setError(''); setBusy(true);
    try {
      const reply = await askAdvisor(next);
      setMessages([...next, { role: 'assistant', content: reply }]);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <>
      <div className="article-top"><div className="wrap" style={{ paddingBottom: 32 }}>
        <span className="eyebrow">Gannon CIS</span>
        <h1 className="title-2" style={{ marginTop: 8 }}>Ask the <em>Advisor</em></h1>
        <p style={{ maxWidth: 640 }}>Ask about prerequisites, what to take next, degree requirements, financial aid and admission. Tell it which courses you have finished for personal advice.</p>
      </div></div>
      <section className="section"><div className="wrap" style={{ maxWidth: 800 }}>
        {messages.length === 0 && (
          <div style={{ marginBottom: 20 }}>
            <b>Try one:</b>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>
              {STARTERS.map((s) => <button key={s} type="button" onClick={() => send(s)} style={{ padding: '8px 12px', border: '1px solid #97002E', background: '#fff', color: '#97002E', borderRadius: 18, cursor: 'pointer', fontSize: 15 }}>{s}</button>)}
            </div>
          </div>
        )}
        <div role="log" aria-live="polite" aria-label="Conversation with the advisor">
          {messages.map((m, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: m.role === 'user' ? 'flex-end' : 'flex-start', marginBottom: 12 }}>
              <div style={{ maxWidth: '85%', padding: '10px 14px', borderRadius: 8, whiteSpace: 'pre-wrap', background: m.role === 'user' ? '#97002E' : '#faf7f8', color: m.role === 'user' ? '#fff' : 'inherit', border: m.role === 'user' ? 'none' : '1px solid #e5d9dc' }}>
                <span className="sr-only" style={{ position: 'absolute', left: -9999 }}>{m.role === 'user' ? 'You said: ' : 'Advisor said: '}</span>{m.content}
              </div>
            </div>
          ))}
          {busy && <p style={{ color: '#555' }}>The advisor is thinking…</p>}
        </div>
        {error && <p className="empty" role="alert">{error}</p>}
        <div ref={end} />
        <form onSubmit={(e) => { e.preventDefault(); send(text); }} style={{ display: 'flex', gap: 8, marginTop: 16 }}>
          <label htmlFor="advisor-q" style={{ position: 'absolute', left: -9999 }}>Your question</label>
          <input id="advisor-q" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="For example: I finished CIS 212. What can I take next?"
            style={{ flex: 1, padding: '12px 14px', fontSize: 16, border: '1px solid #999', borderRadius: 4 }} />
          <button type="submit" disabled={busy || !text.trim()} style={{ padding: '12px 20px', fontSize: 16, background: '#97002E', color: '#fff', border: 0, borderRadius: 4, cursor: 'pointer', opacity: busy || !text.trim() ? 0.6 : 1 }}>Send</button>
        </form>
        <p style={{ fontSize: 13, color: '#555', marginTop: 12 }}>This assistant answers from the department knowledge base and can be wrong or out of date. Do not type your student ID, grades or other personal details. Confirm your schedule with your academic advisor before you register.</p>
      </div></section>
    </>
  );
}
