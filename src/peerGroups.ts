// Groups of makerspaces that are alike rather than near each other. A region
// is where you are; a peer group is who you compare notes and numbers with.
// Only what is said in public goes here: never who belongs.

import type { SizeTier } from './network/model';

export interface PeerGroup {
  id: string; name: string;
  /** Finishes "For ..." on the front page. */
  who: string;
  meets: string;
  /** Which spaces_index size tier its comparison is drawn from. */
  size_tier: SizeTier;
}

export const PEER_GROUPS: PeerGroup[] = [
  { id: 'large-makerspaces', name: 'Large makerspaces', size_tier: 'large',
    who: 'people who run a makerspace of roughly 500 members or a $1 million budget, anywhere in the country',
    meets: 'We meet by video every few months to compare notes on staffing, safety, insurance, buildings and money.' },
];

export const peerGroup = (id?: string | null) => PEER_GROUPS.find((g) => g.id === id);
