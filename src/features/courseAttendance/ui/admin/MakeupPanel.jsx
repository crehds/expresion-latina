/**
 * The "Registrar recuperación" panel (odd/tasks/business-model-d4-attendance S5, S9): which
 * unrecovered absence of the plan, and on which other class of the course within the month. Every
 * error shows at once, from `validateMakeup`; a refusal of the service says what it means and
 * leaves the panel open. `target` is `{ planId, person, course, month, usage, unrecovered,
 * options }`
 * (the plan's `planAttendance` plus names), or null.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, Field, SlideOver, SlideOverActions,
} from '../../../../components';
import { classDateText } from '../../../subscriptions/ui/person/personCopy';
import { validateMakeup } from '../../domain/courseAttendance';
import { classDay } from '../courseAttendanceCopy';
import useCourseAttendance from '../../composition/useCourseAttendance';
import {
  CANCEL, CHOOSE, DATE_SECTION, MAKEUP_ERRORS, MAKEUP_TITLE, MISSED_HINT, MISSED_LABEL,
  MISSED_SECTION, limitReached, makeupDateHint, makeupPreview, makeupRefusal, makeupSubject,
  noClassesLeft, usageHeadline, usageRemaining,
} from './adminAttendanceCopy';

import './css/course-attendance-admin.css';

const keyOf = (c) => `${c.date}|${c.startsAt}`;
const find = (list, key) => list.find((c) => keyOf(c) === key) ?? null;

function Warning() {
  return (
    <svg className="makeup-panel__icon" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3.5L2.5 20h19L12 3.5z" />
      <path d="M12 10v4.5" />
      <path d="M12 17.2v.3" />
    </svg>
  );
}

function Check() {
  return (
    <svg className="makeup-panel__check" aria-hidden="true" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 12l5 5 9-10" />
    </svg>
  );
}

function ErrorLine({ id = undefined, children }) {
  return (
    <p className="makeup-panel__error" id={id} role="alert">
      <Warning />
      {children}
    </p>
  );
}

ErrorLine.propTypes = { id: PropTypes.string, children: PropTypes.node.isRequired };

function Form({ target, onClose, onSaved }) {
  const service = useCourseAttendance();
  // Filled from the start: the only absence there is, and the first class offered.
  const [missedKey, setMissedKey] = useState(
    target.unrecovered.length === 1 ? keyOf(target.unrecovered[0]) : '',
  );
  const [makeupKey, setMakeupKey] = useState(target.options[0] ? keyOf(target.options[0]) : '');
  const [errors, setErrors] = useState([]);
  const [refusal, setRefusal] = useState('');
  const [saving, setSaving] = useState(false);
  const { usage } = target;
  const missed = find(target.unrecovered, missedKey);
  const makeup = find(target.options, makeupKey);
  const missedError = errors.includes('missed-required');

  const submit = async (event) => {
    event.preventDefault();
    setRefusal('');
    const found = validateMakeup({
      missed, makeup, usage, options: target.options,
    });
    setErrors(found);
    if (found.length) return;
    setSaving(true);
    const result = await service.recordMakeup({
      planId: target.planId,
      missed: { date: missed.date, startsAt: missed.startsAt },
      makeup: { date: makeup.date, startsAt: makeup.startsAt },
    });
    setSaving(false);
    if (result.ok) onSaved();
    else setRefusal(makeupRefusal(result.code));
  };

  const limit = errors.includes('limit-reached') ? limitReached(target.person, target.month, usage.limit) : null;
  const dateErrors = ['date-required', 'date-not-offered'].filter((code) => errors.includes(code));

  return (
    <form className="makeup-panel" onSubmit={submit} noValidate>
      {limit && (
        <div className="makeup-panel__alert" role="alert">
          <Warning />
          <span>
            <strong>{limit.title}</strong>
            {limit.detail}
          </span>
        </div>
      )}
      <div className="makeup-panel__usage">
        <strong>{usageHeadline(target.month, usage.used, usage.limit)}</strong>
        <span>{usageRemaining(usage.remaining)}</span>
      </div>
      <section>
        <h3>{MISSED_SECTION}</h3>
        {/* As the mockup: the hint under the select, and the error in its place. */}
        <Field label={MISSED_LABEL}>
          {({ id }) => (
            <>
              <select
                id={id}
                className="field__control"
                aria-describedby={missedError ? `${id}-err` : `${id}-hint`}
                aria-invalid={missedError || undefined}
                value={missedKey}
                onChange={(e) => setMissedKey(e.target.value)}
              >
                <option value="">{CHOOSE}</option>
                {target.unrecovered.map((c) => (
                  <option key={keyOf(c)} value={keyOf(c)}>{classDateText(c.date)}</option>
                ))}
              </select>
              {missedError
                ? <ErrorLine id={`${id}-err`}>{MAKEUP_ERRORS['missed-required']}</ErrorLine>
                : <p className="field__hint" id={`${id}-hint`}>{MISSED_HINT}</p>}
            </>
          )}
        </Field>
      </section>
      <section>
        <h3>{DATE_SECTION}</h3>
        {target.options.length === 0 && (
          <p className="makeup-panel__notice">
            <Warning />
            <span>{noClassesLeft(target.course)}</span>
          </p>
        )}
        {target.options.length > 0 && (
          <div className="makeup-panel__dates" role="group" aria-label={DATE_SECTION}>
            {target.options.map((c) => (
              <button
                key={keyOf(c)}
                type="button"
                className="makeup-panel__date"
                aria-pressed={makeupKey === keyOf(c)}
                onClick={() => setMakeupKey(makeupKey === keyOf(c) ? '' : keyOf(c))}
              >
                {makeupKey === keyOf(c) && <Check />}
                {classDateText(c.date)}
                <span>{`${c.startsAt} a ${c.endsAt}`}</span>
              </button>
            ))}
          </div>
        )}
        <span className="att-muted">{makeupDateHint(target.course)}</span>
        {dateErrors.map((code) => (
          <ErrorLine key={code}>{MAKEUP_ERRORS[code]}</ErrorLine>
        ))}
      </section>
      {missed && makeup && (
        <p className="makeup-panel__preview">
          {makeupPreview(classDay(missed.date), classDay(makeup.date), usage.used + 1, usage.limit)}
        </p>
      )}
      {refusal && <ErrorLine>{refusal}</ErrorLine>}
      <SlideOverActions>
        <Button variant="primary" type="submit" disabled={saving}>{MAKEUP_TITLE}</Button>
        <Button onClick={onClose}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

const classShape = PropTypes.shape({ date: PropTypes.string, startsAt: PropTypes.string });
const targetShape = PropTypes.shape({
  planId: PropTypes.string.isRequired,
  person: PropTypes.string.isRequired,
  course: PropTypes.string.isRequired,
  month: PropTypes.string.isRequired,
  usage: PropTypes.shape({
    used: PropTypes.number, remaining: PropTypes.number, limit: PropTypes.number,
  }).isRequired,
  unrecovered: PropTypes.arrayOf(classShape).isRequired,
  options: PropTypes.arrayOf(classShape).isRequired,
});

Form.propTypes = {
  target: targetShape.isRequired,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};

export default function MakeupPanel({ target = null, onClose, onSaved }) {
  return (
    <SlideOver
      open={Boolean(target)}
      title={MAKEUP_TITLE}
      subtitle={target && makeupSubject(target.person, target.course)}
      onClose={onClose}
    >
      {target && <Form key={target.planId} target={target} onClose={onClose} onSaved={onSaved} />}
    </SlideOver>
  );
}

MakeupPanel.propTypes = {
  target: targetShape,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};
