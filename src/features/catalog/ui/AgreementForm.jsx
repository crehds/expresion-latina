/**
 * "Registrar acuerdo" (odd/tasks/cancellation-agreements S5, D3): what the admin agreed with one
 * person for a class that changed, of a course or a single one. Four kinds, each with its own
 * fields; the optional internal note is read by the administration only. `onRecord({ kind, note,
 * ... })` resolves to a result; recording again for the same person replaces the agreement.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { METHOD_LABEL } from '../../subscriptions/ui/subscriptionsCopy';
import { cycleSessions } from '../domain/cycles';
import { upcomingClassDates } from './CoursesAdminData';
import {
  AGREEMENT_ERRORS, AGREEMENT_FIELDS, AGREEMENT_HINTS, AGREEMENT_KINDS, AGREEMENT_KIND_TITLE,
  AGREEMENT_CHOOSE, CANCEL, REGISTER_AGREEMENT, SAVE_AGREEMENT, WHOLE_CYCLE, classCount,
  COMPENSATION_IN_USE, errorMessage, refundLimit, weekdayDay,
} from './coursesAdminCopy';

const MAX_NOTE = 500;
const AMOUNT = /^\d+(\.\d{1,2})?$/;
const COUNTS = [1, 2, 4];

/** Classes of this or another course in the next weeks, as make-up choices. */
function makeupChoices(courses, today, skip) {
  return courses.flatMap((course) => upcomingClassDates(course, today)
    .filter((c) => !skip.has(`${course.id}|${c.date}|${c.startsAt}`))
    .map((c) => ({
      key: `${course.id}|${c.date}|${c.startsAt}`,
      cycleId: course.cycles
        .find((y) => y.startsOn <= c.date && (!y.endsOn || c.date <= y.endsOn))?.id,
      date: c.date,
      label: `${course.name} — ${weekdayDay(c.date)}, ${c.startsAt}`,
    })))
    .filter((c) => c.cycleId);
}

// shortcut: a cycle with no end has no classes to list here; give it an end to use it.
const cyclesOf = (course, today) => (course?.cycles ?? [])
  .filter((y) => y.endsOn && y.endsOn >= today);

export default function AgreementForm({
  courseId: ownCourseId = null, agreement = null, paid = null, kinds = AGREEMENT_KINDS,
  hints = AGREEMENT_HINTS, courses, holidays, today, skipClasses, onRecord, onSaved, onCancel,
}) {
  const own = courses.find((c) => c.id === ownCourseId);
  const [kind, setKind] = useState(agreement?.kind ?? 'makeup');
  const [classKey, setClassKey] = useState('');
  const [courseId, setCourseId] = useState(own?.id ?? courses[0]?.id ?? '');
  const [cycleId, setCycleId] = useState('');
  const [count, setCount] = useState('1');
  const [from, setFrom] = useState('');
  const [amount, setAmount] = useState((agreement?.amount ?? (paid || null))?.toFixed(2) ?? '');
  const [method, setMethod] = useState(agreement?.method ?? 'cash');
  const [date, setDate] = useState(agreement?.refundedOn ?? today);
  const [note, setNote] = useState(agreement?.note ?? '');
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const choices = makeupChoices(courses, today, skipClasses);
  const cycles = cyclesOf(courses.find((c) => c.id === courseId), today);
  const cycle = cycles.find((y) => y.id === (cycleId || cycles[0]?.id));
  const courseEndsOn = courses.find((c) => c.id === courseId)?.endsOn ?? null;
  const dates = cycle ? [...new Set(cycleSessions({
    cycle, slots: cycle.slots, holidays, courseEndsOn,
  }).map((c) => c.date))].filter((d) => d >= today) : [];
  const wholeCycle = count === 'all';

  const build = () => {
    const found = {};
    const text = note.trim();
    const args = { kind, note: text || null };
    if (text.length > MAX_NOTE) found.note = AGREEMENT_ERRORS.note;
    if (kind === 'makeup') {
      const chosen = choices.find((c) => c.key === classKey);
      if (!chosen) found.class = AGREEMENT_ERRORS.class;
      else args.compensation = { cycleId: chosen.cycleId, firstClass: chosen.date, classCount: 1 };
    }
    if (kind === 'compensation') {
      if (!cycle) found.cycle = AGREEMENT_ERRORS.cycle;
      else if (!wholeCycle && !(from || dates[0])) found.from = AGREEMENT_ERRORS.from;
      else {
        args.compensation = wholeCycle
          ? { cycleId: cycle.id, firstClass: null, classCount: null }
          : { cycleId: cycle.id, firstClass: from || dates[0], classCount: Number(count) };
      }
    }
    if (kind === 'discount' || kind === 'refund') {
      const value = amount.trim();
      if (!AMOUNT.test(value) || Number(value) <= 0) found.amount = AGREEMENT_ERRORS.amount;
      else if (kind === 'refund' && paid !== null && Number(value) > paid) {
        found.amount = refundLimit(paid);
      } else args.amount = Number(value);
    }
    if (kind === 'refund') {
      args.method = method;
      args.refundedOn = date;
      if (!date) found.date = AGREEMENT_ERRORS.date;
    }
    return { found, args };
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const { found, args } = build();
    setErrors(found);
    setMessage(null);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      const result = await onRecord(args);
      if (result.ok) await onSaved();
      else {
        const inUse = result.code === RESULT_CODES.IN_USE;
        setMessage(inUse ? COMPENSATION_IN_USE : errorMessage(result.code || RESULT_CODES.UNKNOWN));
      }
    } catch {
      setMessage(errorMessage(RESULT_CODES.UNKNOWN));
    } finally {
      setSaving(false);
    }
  };

  const select = (label, value, onChange, options, extra = {}) => (
    <Field label={label} hint={extra.hint} error={extra.error}>
      {({ id, describedBy }) => (
        <select
          className="field__control"
          id={id}
          aria-describedby={describedBy}
          value={value}
          onChange={(e) => onChange(e.target.value)}
        >
          {options}
        </select>
      )}
    </Field>
  );
  const money = (label, hint) => (
    <Field label={label} hint={hint} error={errors.amount}>
      {({ id, describedBy }) => (
        <input
          id={id}
          className="field__control"
          inputMode="decimal"
          aria-describedby={describedBy}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
        />
      )}
    </Field>
  );

  return (
    <form className="courses-admin__form" noValidate aria-label={REGISTER_AGREEMENT} onSubmit={submit}>
      {message && <p className="courses-admin__alert text-md" role="alert">{message}</p>}
      <section className="agreement-kinds">
        <h3 className="text-md" id="agreement-kind">{AGREEMENT_KIND_TITLE}</h3>
        <div role="group" aria-labelledby="agreement-kind" className="agreement-kinds__group">
          {kinds.map((k) => (
            <button
              key={k.kind}
              type="button"
              className="agreement-kind"
              aria-pressed={kind === k.kind}
              onClick={() => setKind(k.kind)}
            >
              <span className="agreement-kind__label">{k.label}</span>
              <span className="agreement-kind__hint">{k.hint}</span>
            </button>
          ))}
        </div>
      </section>
      {kind === 'makeup' && select(
        AGREEMENT_FIELDS.class,
        classKey,
        setClassKey,
        [<option key="" value="">{AGREEMENT_CHOOSE}</option>, ...choices.map((c) => <option key={c.key} value={c.key}>{c.label}</option>)],
        { hint: hints.makeup, error: errors.class },
      )}
      {kind === 'compensation' && (
        <>
          {select(
            AGREEMENT_FIELDS.course,
            courseId,
            (v) => { setCourseId(v); setCycleId(''); setFrom(''); },
            courses.map((c) => <option key={c.id} value={c.id}>{c.name}</option>),
          )}
          {select(
            AGREEMENT_FIELDS.cycle,
            cycle?.id ?? '',
            (v) => { setCycleId(v); setFrom(''); },
            cycles.map((y) => <option key={y.id} value={y.id}>{`${y.startsOn} – ${y.endsOn}`}</option>),
            { error: errors.cycle },
          )}
          {select(AGREEMENT_FIELDS.count, count, setCount, [
            ...COUNTS.map((n) => <option key={n} value={String(n)}>{classCount(n)}</option>),
            <option key="all" value="all">{WHOLE_CYCLE}</option>,
          ])}
          {!wholeCycle && select(
            AGREEMENT_FIELDS.from,
            from || dates[0] || '',
            setFrom,
            dates.map((d) => <option key={d} value={d}>{weekdayDay(d)}</option>),
            { hint: hints.compensation, error: errors.from },
          )}
        </>
      )}
      {kind === 'discount' && money(AGREEMENT_FIELDS.discount, hints.discount)}
      {kind === 'refund' && (
        <>
          {money(AGREEMENT_FIELDS.refund, hints.refund)}
          {select(
            AGREEMENT_FIELDS.method,
            method,
            setMethod,
            Object.entries(METHOD_LABEL)
              .map(([value, label]) => <option key={value} value={value}>{label}</option>),
          )}
          <Field label={AGREEMENT_FIELDS.date} error={errors.date}>
            {({ id, describedBy }) => (
              <input id={id} className="field__control" type="date" aria-describedby={describedBy} value={date} onChange={(e) => setDate(e.target.value)} />
            )}
          </Field>
        </>
      )}
      <Field label={AGREEMENT_FIELDS.note} hint="Solo la ve la administración." error={errors.note}>
        {({ id, describedBy }) => (
          <textarea
            className="field__control"
            id={id}
            aria-describedby={describedBy}
            rows={3}
            value={note}
            onChange={(e) => setNote(e.target.value)}
          />
        )}
      </Field>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{SAVE_AGREEMENT}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

AgreementForm.propTypes = {
  /** The course of the class, chosen at first; none for a single class. */
  courseId: PropTypes.string,
  /** The recorded agreement being changed; null to record a new one. */
  agreement: PropTypes.shape({
    kind: PropTypes.string,
    amount: PropTypes.number,
    method: PropTypes.string,
    refundedOn: PropTypes.string,
    note: PropTypes.string,
  }),
  /** What the person paid, when known: the amounts start from it and no refund passes it. */
  paid: PropTypes.number,
  kinds: PropTypes.arrayOf(PropTypes.shape({
    kind: PropTypes.string, label: PropTypes.string, hint: PropTypes.string,
  })),
  hints: PropTypes.objectOf(PropTypes.string),
  /** Every course with its cycles and their slots (`namedCourses`). */
  courses: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  today: PropTypes.string.isRequired,
  /** Classes a make-up cannot take (`courseId|date|startsAt`), such as cancelled ones. */
  skipClasses: PropTypes.instanceOf(Set).isRequired,
  onRecord: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
