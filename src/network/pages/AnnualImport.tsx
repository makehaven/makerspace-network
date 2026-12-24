// "Use an AI assistant" on the annual data form: copy the prompt, paste the
// reply, check each figure, add the ones that are right. Nothing is saved
// until the person adds it, and an answer already on file is never replaced
// unless they tick it.

import { useState } from 'react';
import { buildPrompt, parseReply, type ImportedAnswer, type ImportResult } from '../../../functions/src/annualLogic';
import { METRIC_SECTIONS, reportingYear, type MetricField, type MetricValue } from '../spaceData';

const FIELDS = METRIC_SECTIONS.flatMap((x) => x.fields);

export default function AnnualImport({ year, current, untracked, show, onAdd }: {
  year: number; current: Record<string, MetricValue>; untracked: string[];
  show: (f: MetricField, v: MetricValue) => string; onAdd: (answers: ImportedAnswer[]) => void;
}) {
  const [text, setText] = useState('');
  const [copy, setCopy] = useState<'copied' | 'failed' | null>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<string[]>([]);
  const [added, setAdded] = useState<number | null>(null);
  const prompt = buildPrompt(METRIC_SECTIONS, year, year > reportingYear());

  const onFile = (a: ImportedAnswer): string | null =>
    untracked.includes(a.field.key) ? "We don't track this"
      : current[a.field.key] !== undefined ? show(a.field, current[a.field.key]) : null;
  const said = (a: ImportedAnswer) => (a.untracked ? "We don't track this" : show(a.field, a.value!));

  const check = () => {
    const r = parseReply(text, FIELDS, year);
    setAdded(null);
    if (typeof r === 'string') { setError(r); setResult(null); return; }
    setError(null); setResult(r);
    setPicked(r.answers.filter((a) => onFile(a) === null && !a.warning).map((a) => a.field.key));
  };
  const add = () => {
    const chosen = result!.answers.filter((a) => picked.includes(a.field.key));
    onAdd(chosen);
    setAdded(chosen.length); setResult(null); setText('');
  };

  return (
    <details className="card form-card annual-import">
      <summary><strong>Paste answers from an AI assistant instead</strong> <span className="muted">— if yours can't connect</span></summary>
      <ol>
        <li>
          <p>Copy the prompt and paste it into the assistant you already use. Attach your reports or connect your accounting and membership systems there.</p>
          <p className="muted">Totals are enough. Remove member names and contact details from anything you attach.</p>
          <div className="btn-row">
            <button type="button" className="btn small" onClick={async () => {
              try { await navigator.clipboard.writeText(prompt); setCopy('copied'); } catch { setCopy('failed'); }
            }}>Copy the {year} prompt</button>
            <span role="status">{copy === 'copied' ? 'Copied' : copy === 'failed' ? "Couldn't copy. Open the prompt below and copy it by hand." : ''}</span>
          </div>
          <details><summary>Read the prompt</summary><pre className="annual-prompt" tabIndex={0}>{prompt}</pre></details>
        </li>
        <li>
          <label className="field"><span>Paste the assistant's reply</span>
            <textarea value={text} onChange={(e) => { setText(e.target.value); setResult(null); setError(null); setAdded(null); }} /></label>
          <button type="button" className="btn small" disabled={!text.trim()} onClick={check}>Check the answers</button>
          {error && <p className="error" role="alert">{error}</p>}
          {added !== null && <p role="status">Added {added} answer{added === 1 ? '' : 's'} to the form below.</p>}
        </li>
      </ol>
      {result && (
        <div>
          <h4>Check these before you add them</h4>
          <p className="muted">Assistants make mistakes. Compare each figure with your own records.</p>
          {result.answers.map((a) => {
            const key = a.field.key, was = onFile(a), same = was === said(a);
            return (
              <label key={key} className="annual-check">
                <input type="checkbox" checked={picked.includes(key)}
                       onChange={(e) => setPicked(e.target.checked ? [...picked, key] : picked.filter((k) => k !== key))} />
                <span>
                  {a.field.label}: <strong>{said(a)}</strong>{a.estimate && ' (estimate)'}
                  {a.source && <span className="muted annual-hint">Source given: {a.source}</span>}
                  {was !== null && <span className="muted annual-hint">{same ? 'Same as your current answer' : `Replaces your current answer: ${was}`}</span>}
                  {a.warning && <span className="error annual-hint">{a.warning}</span>}
                </span>
              </label>
            );
          })}
          {result.problems.length > 0 && (
            <div className="notice"><h4>Left out</h4><ul>{result.problems.map((p, i) => <li key={i}>{p}</li>)}</ul></div>
          )}
          {result.answers.length > 0 && (
            <div className="btn-row">
              <button type="button" className="btn small" disabled={!picked.length} onClick={add}>Add {picked.length} answer{picked.length === 1 ? '' : 's'}</button>
            </div>
          )}
        </div>
      )}
    </details>
  );
}
