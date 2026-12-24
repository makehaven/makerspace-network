import { spaceById, label, CAPABILITY_DOMAINS, CAPABILITIES, MAKING_AREAS, completeness, institutionalAccess, keyMachinesIn, VOCAB } from '../data';
import { Suspense, lazy, type ReactNode } from 'react';
import { href, navigate } from '../App';
import Logo from '../components/Logo';
import { openFeedback } from '../components/FeedbackButton';

const SpaceTools = lazy(() => import('../components/SpaceTools'));

/** Straight to this space's own editor. The public pages don't load Firebase,
 *  so they can't tell staff from visitors; the editor does, and offers anyone
 *  who isn't staff yet the way to join the space first. */
function EditListing({ id, children }: { id: string; children: ReactNode }) {
  return (
    <a href={href('space-data', { space: id })}
       onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate('space-data', { space: id }); }}>
      {children}
    </a>
  );
}

export default function SpacePage({ id }: { id: string }) {
  const s = spaceById(id);
  if (!s) return <div className="wrap"><p>No such space.</p></div>;

  const ops = s.operations ?? {};
  const addr = s.address ?? {};
  // A closed space's domain lapses and gets taken over, so never link it.
  const closed = s.status === 'closed';
  const website = closed ? undefined : s.contact?.website;
  const { missing } = completeness(s);
  const caps = new Set(s.capabilities ?? []);
  // Capabilities a key machine already says, so the page doesn't say them twice.
  const implied = new Set((s.key_machines ?? []).map((m) => VOCAB.KeyMachine.get(m)?.capability).filter(Boolean) as string[]);
  const mapQuery = addr.latitude !== undefined
    ? `${addr.latitude},${addr.longitude}`
    : [s.name, addr.street, addr.locality, addr.region].filter(Boolean).join(', ');

  return (
    <>
      <section className="hero">
        <div className="wrap" style={{ display: 'flex', gap: 24, alignItems: 'flex-start' }}>
          <Logo space={s} large />
          <div style={{ minWidth: 0 }}>
            <p className="eyebrow">
              <a href={href('directory')} onClick={(e) => { e.preventDefault(); navigate('directory'); }}>
                Directory
              </a>
              {' · '}{label('SpaceKind', s.kind)}
            </p>
            <h1>{s.name}</h1>
            {s.summary && <p className="lede">{s.summary}</p>}
            {!closed && <p className="edit-listing">Run {s.name}? <EditListing id={s.id}>Update this listing</EditListing></p>}
            {institutionalAccess(s) === 'restricted' && (
              <p className="notice access-note"><strong>Not open to the public.</strong> This space is for its own {s.kind === 'school_makerspace' || s.kind === 'university_makerspace' ? 'students and staff' : 'members or affiliates'}. For a workshop you can join, see the community makerspaces nearby.</p>
            )}
            {institutionalAccess(s) === 'unconfirmed' && (
              <p className="notice access-note"><strong>{s.kind === 'school_makerspace' ? 'A school space.' : 'A campus space.'}</strong> These are usually for their own students and staff. We have not confirmed whether anyone else can use it, so ask before you visit.</p>
            )}
          </div>
        </div>
      </section>

      <div className="wrap" style={{ paddingTop: 26 }}>
        <div className="detail-grid">
          <div>
            {((s.capabilities?.length ?? 0) > 0 || (s.key_machines?.length ?? 0) > 0) && (
              <section className="section">
                <h2>What you can make here</h2>
                {/* Each area lists its key machines first, then whatever else the
                    space does there that those machines don't already say. */}
                {[...MAKING_AREAS, ...CAPABILITY_DOMAINS.filter((d) => !MAKING_AREAS.some((a) => a.domains.includes(d.id))).map((d) => ({ ...d, domains: [d.id] }))].map((a) => {
                  const machines = keyMachinesIn(s, a.id);
                  const others = CAPABILITIES.filter((c) => a.domains.includes(c.domain ?? '') && caps.has(c.id) && !implied.has(c.id));
                  if (!machines.length && !others.length) return null;
                  return (
                    <div className="cap-domain" key={a.id}>
                      <h4>{a.label}</h4>
                      <div className="tags">
                        {machines.map((m) => <span className="tag on" key={m.id}>{m.label}</span>)}
                        {others.map((c) => <span className="tag" key={c.id}>{c.label}</span>)}
                      </div>
                    </div>
                  );
                })}
                {s.other_equipment && <p className="other-equipment"><strong>Also:</strong> {s.other_equipment}</p>}
                {s.verification.status === 'imported' && (
                  <p style={{ fontSize: '0.85rem', color: 'var(--ink-3)', marginTop: 10 }}>
                    Inferred from published descriptions, not confirmed by the space.
                  </p>
                )}
              </section>
            )}

            <Suspense fallback={null}><SpaceTools id={s.id} /></Suspense>

            <section className="section">
              <h2>Practical detail</h2>
              <dl className="kv">
                {ops.access_model && (<><dt>Getting in</dt><dd>{label('AccessModel', ops.access_model)}</dd></>)}
                {ops.public_access !== undefined ? (
                  <><dt>Non-members</dt><dd>{ops.public_access ? 'Can use the space by some route' : 'Members or affiliates only'}</dd></>
                ) : institutionalAccess(s) === 'unconfirmed' && (
                  <><dt>Non-members</dt><dd>Not confirmed</dd></>
                )}
                {(ops.membership_models?.length ?? 0) > 0 && (
                  <><dt>Ways in</dt><dd>{ops.membership_models!.map((m) => label('MembershipModel', m)).join(', ')}</dd></>
                )}
                {ops.eligibility && (<><dt>Who can use it</dt><dd>{label('Eligibility', ops.eligibility)}</dd></>)}
                {ops.monthly_cost_usd && (
                  <><dt>Monthly</dt><dd>
                    ${ops.monthly_cost_usd.min}{ops.monthly_cost_usd.max ? `–$${ops.monthly_cost_usd.max}` : ''}
                    {ops.monthly_cost_usd.as_of && <span style={{ color: 'var(--ink-3)' }}> (as of {ops.monthly_cost_usd.as_of})</span>}
                  </dd></>
                )}
                {ops.minor_policy && (<><dt>Under 18</dt><dd>{label('MinorPolicy', ops.minor_policy)}</dd></>)}
                {ops.tool_lending !== undefined && (<><dt>Tool lending</dt><dd>{ops.tool_lending ? 'Yes' : 'No'}</dd></>)}
                {ops.tax_status && (<><dt>Organisation</dt><dd>{label('TaxStatus', ops.tax_status)}</dd></>)}
                {ops.square_feet && (<><dt>Size</dt><dd>{ops.square_feet.toLocaleString()} sq ft</dd></>)}
                {ops.hours_note && (<><dt>Hours</dt><dd>{ops.hours_note}</dd></>)}
              </dl>
            </section>

            {missing.length > 0 && (
              <div className="notice section">
                <h4>Still to confirm</h4>
                <ul>{missing.map((m) => <li key={m}>{m}</li>)}</ul>
                <p style={{ margin: '10px 0 0' }}>
                  If you run this space,{' '}
                  <EditListing id={s.id}>fill these in on your listing</EditListing>, or{' '}
                  <button type="button" className="linkish" onClick={() => openFeedback(`Correction for ${s.name}: `)}>suggest a correction</button>.
                </p>
              </div>
            )}

            <section className="section">
              <h2>Where this record comes from</h2>
              <p style={{ fontSize: '0.92rem', color: 'var(--ink-2)' }}>
                {label('VerificationStatus', s.verification.status)}
                {s.verification.verified_by && ` — checked by ${s.verification.verified_by}`}
                {s.verification.verified_on && ` on ${s.verification.verified_on}`}.
              </p>
              <div className="scroll-x">
                <table className="data">
                  <thead><tr><th>Source</th><th>Retrieved</th><th>Note</th></tr></thead>
                  <tbody>
                    {s.sources.map((src, i) => (
                      <tr key={i}>
                        <td>{src.url
                          ? <a href={src.url}>{VOCAB.SourceSystem.get(src.system)?.label ?? src.system}</a>
                          : (VOCAB.SourceSystem.get(src.system)?.label ?? src.system)}</td>
                        <td style={{ whiteSpace: 'nowrap' }}>{src.retrieved}</td>
                        <td style={{ color: 'var(--ink-3)' }}>{src.note}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </div>

          <aside>
            <div className="aside" style={{ marginBottom: 14 }}>
              <h3>Visit</h3>
              {addr.street ? (
                <p style={{ margin: '0 0 8px' }}>
                  {addr.street}{addr.street_2 && <><br />{addr.street_2}</>}<br />
                  {addr.locality}{addr.region ? `, ${addr.region}` : ''} {addr.postal_code}
                </p>
              ) : (
                <p style={{ margin: '0 0 8px', color: 'var(--ink-3)' }}>
                  Address not yet recorded{addr.locality ? ` — ${addr.locality}` : ''}
                  {addr.county ? `${addr.locality ? ', ' : ' — '}${addr.county} County` : ''}
                </p>
              )}
              {addr.notes && <p style={{ fontSize: '0.86rem', color: 'var(--ink-2)' }}>{addr.notes}</p>}
              {mapQuery && (
                <p style={{ margin: '0 0 10px' }}>
                  <a href={`https://www.openstreetmap.org/search?query=${encodeURIComponent(mapQuery)}`}>
                    Open in map
                  </a>
                </p>
              )}
              {website && <p style={{ margin: '0 0 4px' }}><a href={website}>{new URL(website).hostname}</a></p>}
              {closed && s.contact?.website && (
                <p style={{ margin: '0 0 4px', color: 'var(--ink-2)' }}>
                  Former website: {new URL(s.contact.website).hostname} (not linked because the space has closed).
                </p>
              )}
              {s.contact?.email && <p style={{ margin: '0 0 4px' }}><a href={`mailto:${s.contact.email}`}>{s.contact.email}</a></p>}
              {s.contact?.phone && <p style={{ margin: 0 }}>{s.contact.phone}</p>}
              {website && (
                <p style={{ marginTop: 12, marginBottom: 0 }}>
                  <a className="btn" href={website}>Visit site</a>
                </p>
              )}
            </div>

            {s.endpoints?.spaceapi && (
              <div className="aside" style={{ marginBottom: 14 }}>
                <h3>Live status</h3>
                <p style={{ margin: 0 }}>
                  This space publishes its own live status through{' '}
                  <a href="https://spaceapi.io">SpaceAPI</a>.
                </p>
              </div>
            )}

            {(s.external_refs?.length ?? 0) > 0 && (
              <div className="aside">
                <h3>Also listed on</h3>
                {s.external_refs!.map((r) => (
                  <p key={r.system} style={{ margin: '0 0 4px' }}>
                    {r.url ? <a href={r.url}>{VOCAB.SourceSystem.get(r.system)?.label ?? r.system}</a>
                           : (VOCAB.SourceSystem.get(r.system)?.label ?? r.system)}
                  </p>
                ))}
              </div>
            )}
            <div className="card" style={{ marginTop: 14 }}>
              <h3>Part of {s.name}?</h3>
              <p className="muted" style={{ margin: '6px 0 10px' }}>
                Join the network to keep this listing current, meet people at other spaces,
                and get invited to meetings that concern your space.
              </p>
              <a className="btn ghost" href={href('join', { space: s.id })}
                 onClick={(e) => { if (e.metaKey || e.ctrlKey) return; e.preventDefault(); navigate('join', { space: s.id }); }}>
                Join as someone at this space
              </a>
            </div>
          </aside>
        </div>
      </div>
    </>
  );
}
