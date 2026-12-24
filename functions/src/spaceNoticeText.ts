// What those emails say, and when. No Firebase here, so tests check it alone.

const SITE = 'https://makerspace.network';
export interface NoticeSpace { name: string; kind?: string; proposed: boolean; proposed_by?: string; claimed?: boolean; city?: string | null; state?: string | null; website?: string | null }

export function whatHappened(before: NoticeSpace | undefined, after: NoticeSpace | undefined): 'waiting' | 'accepted' | null {
  if (!after || (after.kind ?? 'makerspace') === 'partner') return null;
  if (!before && after.proposed) return 'waiting';
  if (before?.proposed && !after.proposed && after.claimed) return 'accepted';
  return null;
}
const line = (s: unknown, max = 160) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, max);

export function waitingText(s: NoticeSpace, who: { name: string; email: string | null; verified: boolean }) {
  const name = line(s.name);
  return {
    Subject: `${name} is waiting to be accepted`,
    TextBody: [
      `${line(who.name)} added a makerspace on Makerspace Network, and it needs someone to accept it.`, '',
      `Makerspace: ${name}`, `Where: ${[line(s.city), line(s.state)].filter(Boolean).join(', ') || 'not given'}`, `Website: ${line(s.website, 300) || 'not given'}`,
      `Added by: ${line(who.name)}, ${who.email ?? 'no email address'}${who.verified ? '' : ' (address not confirmed)'}`, '',
      'Check that this person works there, then accept it here:', `${SITE}/?page=steward&tab=spaces`, '',
      `They become its admin, and can answer its yearly numbers and the basics.${who.verified ? ' Reply to this email to write to them.' : ''}`,
      '', 'You get this because you are a network admin.',
    ].join('\n'),
  };
}
export function acceptedText(s: NoticeSpace, id: string) {
  const name = line(s.name);
  return {
    Subject: `${name} is in: you can start`,
    TextBody: [
      `${name} has been accepted on Makerspace Network, and you are its admin.`, '',
      'Let your own AI assistant fill things in from your files:', `${SITE}/?page=assistant`, '',
      'Or answer by hand:', `Your yearly numbers: ${SITE}/?page=space-data&space=${encodeURIComponent(id)}&tab=annual`,
      `The 12 basics: ${SITE}/?page=space-data&space=${encodeURIComponent(id)}&tab=standards`, '',
      'Sign in with this email address. You can invite colleagues from My network.',
    ].join('\n'),
  };
}
