// What the network asks a makerspace for once a year, and what it gives back.
// Open to anyone, with no sign-in: a director should know both before being
// asked for an email address. Shown at /large-makerspaces, as that group's own
// page, and linked from the home page and /groups.

import { Suspense, lazy } from 'react';
import { CORE_FIELDS, METRIC_SECTIONS, ALL_FIELDS, reportingYear } from '../network/annualQuestions';
import { MIN_PEERS, PRIVACY_LINE, summarize, type Metrics } from '../network/compare';
import CompareRows from '../components/CompareRows';
import { useHint } from '../authHint';
import { openFeedback } from '../components/FeedbackButton';
import { href, navigate } from '../App';
import { JOIN_FROM_ANYWHERE } from '../features';
import type { PeerGroup } from '../peerGroups';

// Every figure below is invented. No real space's answers are used on this page.
const row = (membersEnd: number, membersNew: number, expenses: number, sqftTotal: number, staffFT: number, staffPT: number, revEarned: number): Metrics =>
  ({ membersEnd, membersNew, expenses, sqftTotal, staffFT, staffPT, revEarned });
export const MADE_UP_PEERS: Metrics[] = [
  row(510, 190, 560000, 18000, 3, 9, 74), row(560, 260, 720000, 30000, 4, 8, 81), row(640, 210, 910000, 21000, 6, 7, 66),
  row(700, 330, 860000, 33000, 5, 12, 78), row(780, 290, 1150000, 27000, 10, 14, 59), row(860, 400, 1080000, 43000, 7, 14, 83),
  row(950, 340, 1420000, 40000, 12, 14, 62), row(1100, 520, 1650000, 34000, 9, 18, 88), row(1240, 470, 1900000, 52000, 16, 20, 70),
];
export const MADE_UP_SPACE: Metrics = row(620, 300, 1010000, 20000, 6, 8, 64);

// The list of people needs Firebase, so it loads only for someone signed in.
const GroupHome = lazy(() => import('../network/GroupHome'));

const go = (page: string, params?: Record<string, string>) => (e: React.MouseEvent) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return;
  e.preventDefault(); navigate(page, params);
};

export default function Compare({ group }: { group?: PeerGroup }) {
  const year = reportingYear();
  const { who } = useHint();
  const join = JOIN_FROM_ANYWHERE
    ? <a className="btn" href={href('join')} onClick={go('join')}>Add your makerspace</a>
    : <button type="button" className="btn" onClick={() => openFeedback('Please tell me when my makerspace can add its numbers. We are (name, city and state): ', true)}>Tell me when I can add mine</button>;
  // Someone in the group gets its people first and this explanation on a second
  // tab, without the parts that introduce the group to a stranger.
  const page = (inGroup: boolean) => (
    <>
      {!inGroup && <section className="hero">
        <div className="wrap narrow">
          <p className="eyebrow">{group ? group.name : 'For makerspaces'}</p>
          <h1>See how your makerspace compares</h1>
          <p className="lede">
            Answer {CORE_FIELDS.length} questions about your year. See your members, staff, space and budget
            beside {group ? group.peers : 'makerspaces like yours'}. It's free.
          </p>
          <div className="btn-row">{join}<a className="btn ghost" href="#questions">Read the questions</a></div>
          {group && !who && <p>Already in the group? <a href={href('home')} onClick={go('home')}>Sign in</a>, then come back here to see who else is in it.</p>}
        </div>
      </section>}

      <div className={inGroup ? 'compare-page' : 'wrap narrow compare-page'}>
        <h2>How it works</h2>
        <ol className="ask-steps">
          <li><strong>Add your makerspace.</strong> Sign in with your work email and give its name, city and website. A person checks each new space.</li>
          <li><strong>Answer {CORE_FIELDS.length} questions about {year}.</strong> Your year-end income statement, membership report and payroll have most of the answers. Estimates count, and you can stop and come back, or ask a colleague to do part of it.</li>
          <li><strong>See where you stand.</strong> The comparison opens once {MIN_PEERS} similar spaces have answered.</li>
        </ol>
        {!JOIN_FROM_ANYWHERE && <p>Connecticut spaces can answer now. Everywhere else is next: tell us who you are and we'll write to you when it opens.</p>}

        <h2 id="example">What you'll see</h2>
        <p className="notice"><strong>This is an example.</strong> Example Makerspace and the nine spaces it is compared with are made up, and so is every figure.</p>
        <CompareRows name="Example Makerspace" mine={MADE_UP_SPACE} peers={summarize(MADE_UP_PEERS)} />

        <h2>Who sees your numbers</h2>
        <ul>
          <li><strong>Your own staff</strong> see and edit your answers.</li>
          <li><strong>The network's stewards</strong> can see them, to help and to check for slips.</li>
          <li><strong>Everyone else</strong>{PRIVACY_LINE.replace('Everyone else', '')}</li>
        </ul>
        <p>We ask about the organization, never about a member by name.</p>

        {group && !inGroup && (
          <>
            <h2 id="group">About the group</h2>
            <p>This group is for {group.who}. {group.meets} Conversation between calls is on the group's email list.</p>
            <p><button type="button" className="btn ghost" onClick={() => openFeedback(`I'd like to join the ${group.name.toLowerCase()} group. My makerspace, city and role: `, true)}>Ask to join the group</button></p>
          </>
        )}

        <h2 id="questions">The {CORE_FIELDS.length} questions</h2>
        <dl className="terms">
          {CORE_FIELDS.map((f) => <div key={f.key}><dt>{f.label}</dt><dd>{f.define}{f.find && <span className="muted annual-hint">Usually in: {f.find}</span>}</dd></div>)}
        </dl>
        <details className="more-questions">
          <summary>{ALL_FIELDS.length - CORE_FIELDS.length} more, all optional</summary>
          {METRIC_SECTIONS.map((s) => {
            const rest = s.fields.filter((f) => !f.core);
            return rest.length ? <p key={s.title}><strong>{s.title}:</strong> {rest.map((f) => f.label).join('; ')}.</p> : null;
          })}
        </details>

        <h2>What else would you compare?</h2>
        <p>These questions are new, and spaces that use them should shape them. If you'd rather compare dues, payroll or rent, say so.</p>
        <div className="btn-row">
          {join}
          <button type="button" className="btn ghost" onClick={() => openFeedback('I would like to compare: ')}>Suggest a question</button>
        </div>
      </div>
    </>
  );
  if (!group || !who) return page(false);
  return (
    <Suspense fallback={<div className="wrap" style={{ paddingTop: 40 }}><p role="status">Loading…</p></div>}>
      <GroupHome group={group} outside={page(false)} compare={page(true)} />
    </Suspense>
  );
}
