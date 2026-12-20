/**
 * What the merge page decides from the two records: which one stays, why they match, what each
 * holds and what the join does. The database makes the same choice (the account side survives);
 * the page only has to say it before the admin presses "Unir".
 */
import { subscriptionState } from '../../../subscriptions/domain/subscriptions';
import { ORIGIN_LABEL } from '../../../subscriptions/ui/subscriptionsCopy';
import { weekdayDate } from '../../../subscriptions/ui/admin/adminCopy';
import formatPhone from '../../domain/phone';
import * as copy from './mergeCopy';

/**
 * `{ keep, drop, twoAccounts }`: the person with an account stays; with none, the other record
 * (the one that was already there) stays and the flagged guest is the one that goes.
 */
export function sidesOf(flagged, other) {
  if (flagged.accountId && other.accountId) {
    return { keep: flagged, drop: other, twoAccounts: true };
  }
  return flagged.accountId
    ? { keep: flagged, drop: other, twoAccounts: false }
    : { keep: other, drop: flagged, twoAccounts: false };
}

/** The reasons the two match, as the "Por qué coinciden" band says them. */
export function reasonsOf(candidate, flagged) {
  return [
    candidate.emailMatches && flagged.email && copy.sameEmail(flagged.email),
    candidate.phoneMatches && flagged.phone && copy.samePhone(formatPhone(flagged.phone)),
  ].filter(Boolean);
}

/**
 * What a person holds now (pending or confirmed, not expired), from the admin's `list` and
 * `listDetails` rows of that person: `[{ id, name, label, state }]`.
 */
export function holdingsOf(list, details, courses, now) {
  const detailOf = new Map(details.map((d) => [d.id, d]));
  return list.flatMap((row) => {
    const more = detailOf.get(row.id);
    const state = subscriptionState({
      status: row.status, expiresAt: more?.expiresAt ?? null, now,
    });
    if (state !== 'pending' && state !== 'confirmed') return [];
    const course = courses.find((c) => c.id === more?.plans?.[0]?.courseId);
    const names = {
      single: row.singleClassName,
      course: course?.name ?? ORIGIN_LABEL.course,
      package: row.packageName ?? ORIGIN_LABEL.package,
      custom: ORIGIN_LABEL.custom,
      compensation: ORIGIN_LABEL.compensation,
    };
    const name = names[row.origin] ?? ORIGIN_LABEL.course;
    const label = row.origin === 'single' && row.singleClassDay
      ? `${name} · ${weekdayDate(row.singleClassDay, 'short')}`
      : name;
    return [{
      id: row.id, name, label, state,
    }];
  });
}
