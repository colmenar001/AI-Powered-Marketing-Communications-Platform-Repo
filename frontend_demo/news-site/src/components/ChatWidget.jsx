import { useEffect, useRef, useState } from 'react';
import { askAdvisor } from '../api';
import knight from '../assets/goldenknight.jpg';

const STARTERS = [
  'I am a junior. Which courses can I take next?',
  'What are the prerequisites for CIS 480?',
  'What do I need to apply for financial aid?',
];

// Advisor chatbot, bottom right on every page. It answers only from the department knowledge base.
// Other parts of the site open it with window.dispatchEvent(new Event('open-advisor')).
export default function ChatWidget() {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener('open-advisor', show);
    return () => window.removeEventListener('open-advisor', show);
  }, []);
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const end = useRef(null);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [messages, busy, open]);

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
    <div className="chat" onKeyDown={(e) => e.key === 'Escape' && setOpen(false)}>
      {open && (
        <section className="chat-panel" aria-label="CIS Advisor chat">
          <header className="chat-head">
            <img src={knight} alt="" />
            <b>CIS Advisor</b>
            <button type="button" onClick={() => setOpen(false)} aria-label="Close chat">×</button>
          </header>
          <div className="chat-log" role="log" aria-live="polite" aria-label="Conversation with the advisor">
            <div className="chat-greet"><img src={knight} alt="" /><div className="chat-msg">Hi! I'm the CIS advising assistant. Ask me about classes, prerequisites or what to take next.</div></div>
            {messages.length === 0 && STARTERS.map((s) => <button key={s} type="button" className="chat-starter" onClick={() => send(s)}>{s}</button>)}
            {messages.map((m, i) => <div key={i} className={m.role === 'user' ? 'chat-msg me' : 'chat-msg'}>{m.content}</div>)}
            {busy && <div className="chat-msg">The advisor is thinking…</div>}
            {error && <div className="chat-error" role="alert">{error}</div>}
            <div ref={end} />
          </div>
          <form onSubmit={(e) => { e.preventDefault(); send(text); }}>
            <input autoFocus aria-label="Your question" value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Write a message…" />
            <button type="submit" disabled={busy || !text.trim()} aria-label="Send">➤</button>
          </form>
          <p className="chat-note">Can be wrong or out of date. Do not type student IDs, grades or personal details. Confirm with your academic advisor.</p>
        </section>
      )}
      <button type="button" className="chat-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-label={open ? 'Close advisor chat' : 'Open advisor chat'}>
        {open ? <span aria-hidden="true">×</span> : <img src={knight} alt="" />}
      </button>
    </div>
  );
}
