// Where a makerspace's sign-in page sends people back to (docs/SPACE-SIGN-IN.md).

import { useEffect, useRef, useState } from 'react';
import { finishSpaceSignIn } from '../spaceSignIn';
import { PageLink } from './shared';

export default function SsoCallback() {
  const [error, setError] = useState<string | null>(null);
  const once = useRef(false);
  useEffect(() => {
    // The code works once; React's development double-run must not spend it twice.
    if (once.current) return;
    once.current = true;
    finishSpaceSignIn().then((r) => {
      // Someone with no profile yet goes to the draft their space filled in.
      const to = r.draft ? '/?page=maker-edit&from=space' : r.back.startsWith('/') && !r.back.startsWith('//') ? r.back : '/?page=home';
      window.location.replace(to);
    }).catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);
  return (
    <div className="wrap narrow" style={{ paddingTop: 40, paddingBottom: 50 }}>
      {error ? (
        <div className="notice" role="alert">
          <p style={{ marginTop: 0 }}>{error}</p>
          <PageLink className="btn small" page="home">Back to sign-in</PageLink>
        </div>
      ) : <p>Signing you in…</p>}
    </div>
  );
}
