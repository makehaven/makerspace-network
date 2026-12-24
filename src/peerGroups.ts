// Groups of makerspaces that are alike rather than near each other: by size, by
// the kind of place they are in, or by another affiliation. A region is where
// you are; a group is who you compare notes with. Add one here and it appears
// on the home page and at /groups, with its own page at /<id>. List a group only
// once it exists.
// Only what is said in public goes here: never who belongs.

import type { SizeTier } from './network/model';

export interface PeerGroup {
  id: string; name: string;
  /** Finishes "For ..." on the front page. */
  who: string;
  meets: string;
  /** Finishes "beside ..." on its page. */
  peers: string;
  /** For a group defined by size: the spaces_index tier its comparison is drawn from. */
  size_tier?: SizeTier;
}

export const PEER_GROUPS: PeerGroup[] = [
  { id: 'large-makerspaces', name: 'Large makerspaces', peers: 'other large makerspaces', size_tier: 'large',
    who: 'people who run a makerspace of roughly 500 members or a $1 million budget, anywhere in the country',
    meets: 'We meet by video every few months to compare notes on staffing, safety, insurance, buildings and money.' },
];

export const peerGroup = (id?: string | null) => PEER_GROUPS.find((g) => g.id === id);
