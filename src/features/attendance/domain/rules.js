/**
 * What a viewer sees of attendance on the public schedule (Design D4): whether they get
 * controls at all (`controlsShown`), whether a member without them still has a class to cancel
 * (`cancelsLeft`), and the control state of one occurrence (`controlState`).
 *
 * `controlState` mirrors the RLS policies in
 * supabase/migrations/20260924150000_attendance_confirmations.sql:
 * `confirm_own` (consent + not started + within 7 days + can_confirm) and
 * `cancel_own_before_start` (consent + not started), with the administrator
 * branch of supabase/migrations/20261022120000_attendance_admin_free_access.sql:
 * `confirm_own` lets an administrator through its last clause without a paid
 * period.
 */

import { limaInstant, todayInLima } from '../../../shared/limaCalendar';
import { isActiveOn } from '../../membership/domain/rules';
import { OCCURRENCE_KEY_FIELDS, occurrenceKey } from './occurrences';

const CONFIRM_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * Whether the viewer gets attendance controls at all: an administrator (only the exact `true`),
 * or a member with a period covering today in Lima. A membership is one way to sign up, never a
 * gate: anyone else sees the schedule as a visitor does.
 *
 * @param {object} params
 * @param {{periods: {startsOn: string, endsOn: string}[]}|null} params.membership
 *   null for a visitor
 * @param {Date} params.now
 * @param {boolean} [params.isAdmin]
 * @returns {boolean}
 */
export function controlsShown({ membership, now, isAdmin = false }) {
  if (membership == null) return false;
  return isAdmin === true || isActiveOn(membership.periods, todayInLima(now));
}

/**
 * Whether a member without controls still has a class to cancel: one confirmed before the
 * membership lapsed that has not started (cancel_own_before_start), whose X stays on the card.
 *
 * @param {object} params
 * @param {{periods: object[]}|null} params.membership null for a visitor
 * @param {Date} params.now
 * @param {Set<string>} params.confirmedKeys occurrence keys (occurrenceKey)
 * @returns {boolean}
 */
export function cancelsLeft({ membership, now, confirmedKeys }) {
  if (membership == null) return false;
  const at = (parts, field) => parts[OCCURRENCE_KEY_FIELDS.indexOf(field)];
  return [...confirmedKeys].some((key) => {
    const parts = key.split('|');
    try {
      return limaInstant(at(parts, 'classDate'), at(parts, 'startTime')) > now;
    } catch {
      return false; // A malformed confirmation must not break the schedule; it explains nothing.
    }
  });
}

/**
 * @param {object} params
 * @param {object} params.occurrence one occurrence, from occurrenceOn/nextOccurrence
 * @param {Date} params.now
 * @param {{periods: {startsOn: string, endsOn: string}[]}|null} params.membership
 *   null for a visitor; otherwise a signed-in, consented member's paid periods
 * @param {Set<string>} params.confirmedKeys occurrence keys (occurrenceKey)
 *   the member has already confirmed
 * @param {boolean} [params.isAdmin] whether the viewer is an administrator, who
 *   has free access to classes: never `hidden` for lack of a period or `uncovered`.
 *   Only the exact `true` counts, and the database stays the authority.
 * @returns {'hidden'|'uncovered'|'confirm'|'cancel'|'started'}
 */
export function controlState({
  occurrence, now, membership, confirmedKeys, isAdmin = false,
}) {
  if (membership == null) return 'hidden';

  const nowMs = now.getTime();

  // confirm_own and cancel_own_before_start both require starts_at > now().
  if (occurrence.startsAt.getTime() <= nowMs) return 'started';

  // cancel_own_before_start needs only consent + not started, so a member
  // whose membership has since lapsed can still cancel.
  if (confirmedKeys.has(occurrenceKey(occurrence))) return 'cancel';

  // confirm_own's WITH CHECK bounds starts_at <= now() + interval '7 days'.
  if (occurrence.startsAt.getTime() > nowMs + CONFIRM_WINDOW_MS) return 'hidden';

  // An administrator needs no paid period: the window and the start, checked
  // above, are the only rules left for them.
  if (isAdmin === true) return 'confirm';

  if (!controlsShown({ membership, now })) return 'hidden';
  if (!isActiveOn(membership.periods, occurrence.classDate)) return 'uncovered';

  return 'confirm';
}
