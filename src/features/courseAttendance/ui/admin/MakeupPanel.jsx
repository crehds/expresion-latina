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

function Form({ target, onClose, onSaved }) {
  const service = useCourseAttendance();
  const [missedKey, setMissedKey] = useState('');
  const [makeupKey, setMakeupKey] = useState('');
  const [errors, setErrors] = useState([]);
  const [refusal, setRefusal] = useState('');
  const [saving, setSaving] = useState(false);
  const { usage } = target;
  const missed = find(target.unrecovered, missedKey);
  const makeup = find(target.options, makeupKey);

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
      <p className="text-md">{makeupSubject(target.person, target.course)}</p>
      {limit && (
        <div className="makeup-panel__alert" role="alert">
          <p className="text-md">{limit.title}</p>
          <p className="text-md">{limit.detail}</p>
        </div>
      )}
      <div>
        <p className="text-md">{usageHeadline(target.month, usage.used, usage.limit)}</p>
        <p className="person-attendance__line">{usageRemaining(usage.remaining)}</p>
      </div>
      <section>
        <h3 className="heading-xs">{MISSED_SECTION}</h3>
        <Field
          label={MISSED_LABEL}
          hint={MISSED_HINT}
          error={errors.includes('missed-required') ? MAKEUP_ERRORS['missed-required'] : undefined}
        >
          {({ id, describedBy, invalid }) => (
            <select
              id={id}
              className="field__control"
              aria-describedby={describedBy}
              aria-invalid={invalid || undefined}
              value={missedKey}
              onChange={(e) => setMissedKey(e.target.value)}
            >
              <option value="">{CHOOSE}</option>
              {target.unrecovered.map((c) => (
                <option key={keyOf(c)} value={keyOf(c)}>{classDateText(c.date)}</option>
              ))}
            </select>
          )}
        </Field>
      </section>
      <section>
        <h3 className="heading-xs">{DATE_SECTION}</h3>
        <div className="makeup-panel__dates" role="group" aria-label={DATE_SECTION}>
          {target.options.map((c) => (
            <button
              key={keyOf(c)}
              type="button"
              className="makeup-panel__date"
              aria-pressed={makeupKey === keyOf(c)}
              onClick={() => setMakeupKey(keyOf(c))}
            >
              {classDateText(c.date)}
              <span>{`${c.startsAt} a ${c.endsAt}`}</span>
            </button>
          ))}
        </div>
        <p className="person-attendance__line">{makeupDateHint(target.course)}</p>
        {errors.includes('no-classes-left') && (
          <p className="field__error" role="alert">{noClassesLeft(target.course)}</p>
        )}
        {dateErrors.map((code) => (
          <p className="field__error" role="alert" key={code}>{MAKEUP_ERRORS[code]}</p>
        ))}
      </section>
      {missed && makeup && (
        <p className="makeup-panel__preview">
          {makeupPreview(classDay(missed.date), classDay(makeup.date), usage.used + 1, usage.limit)}
        </p>
      )}
      {refusal && <p className="text-md" role="alert">{refusal}</p>}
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
    <SlideOver open={Boolean(target)} title={MAKEUP_TITLE} onClose={onClose}>
      {target && <Form key={target.planId} target={target} onClose={onClose} onSaved={onSaved} />}
    </SlideOver>
  );
}

MakeupPanel.propTypes = {
  target: targetShape,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};
