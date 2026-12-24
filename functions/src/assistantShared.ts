// Which assistants may connect. Free of Node imports so the approval page
// (src/network/pages/Assistant.tsx) shows the name the server will use.

/** Where a sign-in may be sent back to, and the name the person is shown.
 *  A fixed list: with open registration anyone could register as "Claude" and
 *  collect the sign-in, so the name comes from the address, never the client. */
export function appName(redirect: unknown): string | null {
  if (typeof redirect !== 'string' || redirect.length > 500) return null;
  let u: URL;
  try { u = new URL(redirect); } catch { return null; }
  if (u.username || u.password || u.hash) return null;
  if (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return 'An app on this computer';
  const at = u.origin + u.pathname;
  if (['https://claude.ai/api/mcp/auth_callback', 'https://claude.com/api/mcp/auth_callback'].includes(at)) return 'Claude';
  if (at === 'https://chatgpt.com/connector_platform_oauth_redirect' || /^https:\/\/chatgpt\.com\/connector\/oauth\/[\w-]+$/.test(at)) return 'ChatGPT';
  if (at === 'https://www.perplexity.ai/rest/connections/oauth_callback') return 'Perplexity';
  return null;
}
