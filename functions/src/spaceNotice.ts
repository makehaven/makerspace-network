// Email about a makerspace someone added while joining (docs/PEOPLE.md): the
// people who can accept it hear that it is waiting, and the person who added
// it hears when it is accepted.
//
// Who can accept is who firestore.rules lets: stewardships with network_admin.
// Giving someone that role is all it takes for them to get this email too.

import { getAuth } from 'firebase-admin/auth';
import { getFirestore } from 'firebase-admin/firestore';
import { logger } from 'firebase-functions/v2';
import { onDocumentWritten } from 'firebase-functions/v2/firestore';
import { POSTMARK_FROM_EMAIL, POSTMARK_SERVER_TOKEN, sendBatch } from './postmark';
import { acceptedText, waitingText, whatHappened, type NoticeSpace } from './spaceNoticeText';

const account = (uid: string) => getAuth().getUser(uid).catch(() => null);

export const spaceNotice = onDocumentWritten(
  { document: 'spaces_index/{spaceId}', secrets: [POSTMARK_SERVER_TOKEN, POSTMARK_FROM_EMAIL], region: 'us-central1', maxInstances: 5 },
  async (event) => {
    const before = event.data?.before.data() as NoticeSpace | undefined;
    const after = event.data?.after.data() as NoticeSpace | undefined;
    const what = whatHappened(before, after);
    if (!what || !after?.proposed_by) return;
    const asker = await account(after.proposed_by);
    const from = `Makerspace Network <${POSTMARK_FROM_EMAIL.value()}>`;
    const messages: { id: string; body: Record<string, unknown> }[] = [];

    if (what === 'waiting') {
      const person = await getFirestore().doc(`people/${after.proposed_by}`).get();
      const who = { name: String(person.get('name') ?? asker?.displayName ?? 'Someone'), email: asker?.email ?? null, verified: !!asker?.emailVerified };
      const admins = await getFirestore().collection('stewardships').where('network_admin', '==', true).get();
      for (const a of admins.docs) {
        const u = await account(a.id);
        if (!u?.email || !u.emailVerified || u.disabled) continue;
        messages.push({ id: a.id, body: { From: from, To: u.email, ...(who.email && who.verified ? { ReplyTo: who.email } : {}), ...waitingText(after, who), MessageStream: 'outbound' } });
      }
    } else if (asker?.email && asker.emailVerified && !asker.disabled) {
      messages.push({ id: asker.uid, body: { From: from, To: asker.email, ...acceptedText(after, event.params.spaceId), MessageStream: 'outbound' } });
    }
    const sent = messages.length ? await sendBatch(messages) : [];
    logger[sent.length === messages.length && sent.length ? 'info' : 'warn']('space notice', { space: event.params.spaceId, what, wanted: messages.length, sent: sent.length });
  },
);
