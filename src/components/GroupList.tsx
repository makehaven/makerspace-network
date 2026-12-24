// The groups a makerspace can belong to beyond its region, on the home page and
// at /groups. Public, unlike the mailing lists at ?page=groups.

import { href, navigate } from '../App';
import { PEER_GROUPS } from '../peerGroups';
import { openFeedback } from './FeedbackButton';

export default function GroupList() {
  return (
    <>
      <div className="region-list">{PEER_GROUPS.map((g) => (
        <a className="region-link" key={g.id} href={href(g.id)} onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault(); navigate(g.id);
        }}>
          <div><h3>{g.name}</h3><span>For {g.who}</span></div><span className="region-arrow" aria-hidden="true">→</span>
        </a>
      ))}</div>
      <p className="region-invite"><button type="button" className="linkish" onClick={() => openFeedback("I'd like to start a group for makerspaces that: ", true)}>Ask to start a group</button></p>
    </>
  );
}
