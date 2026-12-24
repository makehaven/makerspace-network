// The parts of sign-in-with-your-space the browser shows too, kept free of
// Node imports so src/ can import them (as it does makerLogic.ts).

/** The line under the sign-in button. Its hash is stored with each link, so a
 *  later change of wording can tell who agreed to which. */
export const consentLine = (spaceName: string) =>
  `${spaceName} will share your name, email, membership status and the maker details on your ${spaceName} profile. You check them before anything is saved.`;

/** How long a "Member of …" mark lasts without a fresh sign-in through that space. */
export const MARK_DAYS = 395;
export const markIsFresh = (checkedAt: string | undefined, now = Date.now()) =>
  !!checkedAt && now - Date.parse(checkedAt) < MARK_DAYS * 86_400_000;
