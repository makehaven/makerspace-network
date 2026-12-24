import { useEffect, useState } from 'react';

/** Open the feedback panel from anywhere, optionally with a starting message.
 *  `needsReply` is for a request someone has to answer, such as joining a
 *  group: it asks for an email address, because without one nobody can. */
export function openFeedback(prefill = '', needsReply = false) {
  window.dispatchEvent(new CustomEvent('open-feedback', { detail: { prefill, needsReply } }));
}

/** A corner button on every page. Early users are the ones who find what is
 *  broken; make telling us the easiest thing on the page. */
export default function FeedbackButton() {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState('');
  const [email, setEmail] = useState('');
  const [reply, setReply] = useState(false);
  const [state, setState] = useState<'idle' | 'sending' | 'sent' | 'error'>('idle');

  useEffect(() => {
    const onOpen = (e: Event) => {
      const { prefill, needsReply } = (e as CustomEvent<{ prefill: string; needsReply: boolean }>).detail;
      if (prefill) setMessage(prefill);
      setReply(needsReply); setOpen(true); setState('idle');
    };
    window.addEventListener('open-feedback', onOpen);
    return () => window.removeEventListener('open-feedback', onOpen);
  }, []);

  if (!open) {
    return <button type="button" className="feedback-fab" onClick={() => { setReply(false); setOpen(true); setState('idle'); }}>Feedback</button>;
  }
  return (
    <form className="feedback-panel" onSubmit={async (e) => {
      e.preventDefault(); setState('sending');
      try {
        const { sendFeedback } = await import('../network/feedback');
        await sendFeedback(message, email);
        setState('sent'); setMessage('');
      } catch { setState('error'); }
    }}>
      <div className="feedback-head">
        <strong>{reply ? 'Tell us about your makerspace' : 'Tell us what you think'}</strong>
        <button type="button" className="linkish" onClick={() => setOpen(false)} aria-label="Close">Close</button>
      </div>
      {state === 'sent' ? (
        <p>Thanks, we got it. <button type="button" className="linkish" onClick={() => setState('idle')}>Send more</button></p>
      ) : (
        <>
          <p className="muted">{reply ? 'A person reads this and writes back.' : "What's confusing, missing or broken? Tell us here."}</p>
          <textarea required rows={5} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} autoFocus />
          <label className="field"><span>Your email {!reply && <em>optional, if you'd like a reply</em>}</span>
            <input type="email" required={reply} maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} /></label>
          {state === 'error' && <p className="error">That didn't send. Please try again in a moment.</p>}
          <button className="btn" disabled={state === 'sending' || !message.trim()}>{state === 'sending' ? 'Sending…' : reply ? 'Send' : 'Send feedback'}</button>
        </>
      )}
    </form>
  );
}
