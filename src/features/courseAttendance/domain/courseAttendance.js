/**
 * Course attendance and make-ups, pure rules (odd/tasks/business-model-d4-attendance S3, S5, S7,
 * S9). The database decides the same rules; these show them. Returns codes, never user text.
 *
 * A class is identified by (date, startsAt); shape `{ date, startsAt, endsAt }`.
 * Absences `{ classDate, startsAt }`; make-ups
 * `{ missedDate, missedStartsAt, makeupDate, makeupStartsAt }`; cancelled `{ date, startsAt }`.
 */
import { limaInstant } from '../../../shared/limaCalendar';

/** Make-ups a partial plan may use; mirrors the database rule. */
export const MAKEUP_LIMIT = 2;

const key = (date, startsAt) => `${date} ${startsAt}`;

/** True once the class has ended, in Lima time. */
export function classEnded({ date, endsAt, now }) {
  return limaInstant(date, endsAt) <= now;
}

/**
 * Each class with `state` ('cancelled' when the course cancelled it, 'postponed' when it moved,
 * 'enrolled' before it ends, 'absent' when marked, 'attended' after it ends unmarked: attendance is
 * assumed) and `recoveredOn` (`{ date, startsAt }` or null). `cancelled` is `[{ date, startsAt }]`.
 *
 * A postponed class (`postponements` `[{ id, date, startsAt, newDate, newStartsAt, newEndsAt }]`,
 * the original key) stays the plan's class (S3): its row reads 'postponed' with `movedTo`, and the
 * moved class follows as its own row at the new date and time, with `postponedFrom`. That row reads
 * 'postponement-miss' when the plan has a mark in `misses` `[{ postponementId }]` (not an absence,
 * S7), else 'absent' (absences keep the original key), 'attended' or 'enrolled' by the new end.
 */
export function planClassStates({
  classes, absences, makeups, cancelled = [], postponements = [], misses = [], now,
}) {
  const absent = new Set(absences.map((a) => key(a.classDate, a.startsAt)));
  const off = new Set(cancelled.map((c) => key(c.date, c.startsAt)));
  const moved = new Map(postponements.map((p) => [key(p.date, p.startsAt), p]));
  const missed = new Set(misses.map((m) => m.postponementId));
  const recovered = new Map(makeups.map((m) => [key(m.missedDate, m.missedStartsAt),
    { date: m.makeupDate, startsAt: m.makeupStartsAt }]));
  const stateOf = (k, c, miss) => {
    if (miss) return 'postponement-miss';
    if (absent.has(k)) return 'absent';
    return classEnded({ date: c.date, endsAt: c.endsAt, now }) ? 'attended' : 'enrolled';
  };
  const rows = classes.flatMap((c) => {
    const k = key(c.date, c.startsAt);
    const p = moved.get(k);
    if (off.has(k)) return [{ ...c, state: 'cancelled', recoveredOn: null }];
    if (!p) {
      const state = stateOf(k, c, false);
      return [{ ...c, state, recoveredOn: state === 'absent' ? recovered.get(k) ?? null : null }];
    }
    const to = { date: p.newDate, startsAt: p.newStartsAt, endsAt: p.newEndsAt };
    const state = stateOf(k, to, missed.has(p.id));
    return [
      {
        ...c, state: 'postponed', recoveredOn: null, movedTo: to,
      },
      {
        ...to, state, recoveredOn: state === 'absent' ? recovered.get(k) ?? null : null, postponedFrom: { date: c.date, startsAt: c.startsAt },
      },
    ];
  });
  return rows.sort((a, b) => key(a.date, a.startsAt).localeCompare(key(b.date, b.startsAt)));
}

/** `applies` only for a partial plan (S5); the others read `used`, `remaining` and `limit`. */
export function makeupUsage({ plan, makeups }) {
  const used = makeups.length;
  return {
    applies: plan.kind === 'partial',
    used,
    remaining: Math.max(MAKEUP_LIMIT - used, 0),
    limit: MAKEUP_LIMIT,
  };
}

/** The absent classes with no make-up. */
export function unrecoveredAbsences({ classStates }) {
  return classStates.filter((c) => c.state === 'absent' && !c.recoveredOn);
}

/** The cycle's classes a make-up may take, in the cycle's order; a past date is allowed. */
export function makeupOptions({
  cycleClasses, planClasses, cancelled, makeups,
}) {
  const taken = new Set([
    ...planClasses.map((c) => key(c.date, c.startsAt)),
    ...cancelled.map((c) => key(c.date, c.startsAt)),
    ...makeups.map((m) => key(m.makeupDate, m.makeupStartsAt)),
  ]);
  return cycleClasses.filter((c) => !taken.has(key(c.date, c.startsAt)));
}

/**
 * Every error code at once, in a stable order: 'missed-required', 'date-required',
 * 'limit-reached', 'no-classes-left', 'date-not-offered'. `missed` and `makeup` are class
 * `{ date, startsAt }` or null.
 */
export function validateMakeup({
  missed, makeup, usage, options,
}) {
  const errors = [];
  if (!missed) errors.push('missed-required');
  if (!makeup) errors.push('date-required');
  if (usage.remaining === 0) errors.push('limit-reached');
  if (options.length === 0) errors.push('no-classes-left');
  if (makeup && options.length > 0
    && !options.some((o) => o.date === makeup.date && o.startsAt === makeup.startsAt)) {
    errors.push('date-not-offered');
  }
  return errors;
}
