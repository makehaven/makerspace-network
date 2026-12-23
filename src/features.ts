/** Parts of the site that exist but are not linked yet.
 *
 *  The public Makers directory stays hidden until enough people have profiles
 *  for it to be worth browsing. Its pages still work by direct link, and people
 *  can still make and edit a profile; it just is not advertised. */
export const SHOW_MAKERS_DIRECTORY = false;

/** Spaces outside the directory's regions can be added, answer the annual
 *  questions and compare. Needs firestore.rules and the join changes released
 *  first; until then the public pages take a name instead of sending a
 *  director into a form that cannot finish. */
export const JOIN_FROM_ANYWHERE = false;
