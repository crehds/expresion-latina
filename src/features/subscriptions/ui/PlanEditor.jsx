/**
 * The plan of one course in a subscription (S4): the cycle, full or partial, and for a partial the
 * first class and how many. It reads the course's cycles and the holidays itself, shows the
 * classes the plan covers (a holiday is not a class: "No cuenta, el feriado no se dicta") and the
 * refusals of `planClasses`, as the person typing sees them.
 *
 * `value` is `{ cycleId, kind: 'full'|'partial', firstClass, classCount }` (`firstClass` an ISO
 * date or '', `classCount` a number or ''); `onChange(nextValue)`. `error` is a message for the
 * editor, or `{ cycleId, firstClass, classCount }` messages for each field.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useContext, useEffect, useState,
} from 'react';
import { cycleMonth } from '../../catalog/domain/monthRows';

import { Button, Field, SegmentedControl } from '../../../components';
import BackendContext from '../../../shared/backend/BackendContext';
import { monthLabel } from '../../catalog/ui/coursesAdminCopy';
import { loadCoursesData, namedCourses } from '../../catalog/ui/CoursesAdminData';
import { cycleSessions } from '../../catalog/domain/cycles';
import { holidaysOnClassDays, planClasses } from '../domain/subscriptions';
import {
  COPY, PLAN_REFUSAL, WEEKDAYS, classDateText, cycleRange,
} from './person/personCopy';
import { PLAN_LABEL } from './subscriptionsCopy';

import './css/plan-editor.css';

const LOAD_ERROR = 'No pudimos cargar los ciclos de este curso.';
const PLAN_OPTIONS = Object.entries(PLAN_LABEL).map(([value, label]) => ({ value, label }));

const hours = (slots) => [...new Set(slots.map((s) => `${s.startsAt}–${s.endsAt}`))].join(', ');
const slotsText = (slots) => {
  const names = [...new Set(slots.map((s) => s.weekday))]
    .sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7))
    .map((weekday) => WEEKDAYS[weekday].toLowerCase());
  const joined = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`;
  return `${joined.charAt(0).toUpperCase()}${joined.slice(1)}, ${hours(slots)}`;
};

const fieldError = (error, key) => (typeof error === 'object' && error ? error[key] : undefined);

export default function PlanEditor({
  courseId, value, onChange, error = undefined,
}) {
  const { services } = useContext(BackendContext);
  const catalog = services?.catalog ?? null;
  const coursesAdmin = services?.coursesAdmin ?? null;
  const [state, setState] = useState({ phase: 'loading' });

  const load = useCallback(async () => {
    const result = await loadCoursesData(catalog, coursesAdmin);
    const course = result.ok ? namedCourses(result.data).find((c) => c.id === courseId) : null;
    setState(course
      ? { phase: 'ready', cycles: course.cycles.filter((c) => c.endsOn), holidays: result.data.holidays }
      : { phase: 'failed' });
  }, [catalog, coursesAdmin, courseId]);

  useEffect(() => {
    if (catalog && coursesAdmin) load();
  }, [catalog, coursesAdmin, load]);

  if (!catalog || !coursesAdmin) return null;
  if (state.phase === 'loading') return <p className="text-md" role="status">{COPY.loading}</p>;
  if (state.phase === 'failed') {
    return (
      <div className="plan-editor" role="alert">
        <p className="text-md">{LOAD_ERROR}</p>
        <Button onClick={() => { setState({ phase: 'loading' }); load(); }}>Reintentar</Button>
      </div>
    );
  }

  const { cycles, holidays } = state;
  const cycle = cycles.find((c) => c.id === value.cycleId);
  const classes = cycle ? cycleSessions({ cycle, slots: cycle.slots, holidays }) : [];
  const partial = value.kind === 'partial';
  const set = (patch) => onChange({ ...value, ...patch });
  const firstDates = [...new Set(classes.map((c) => c.date))];
  const held = cycle ? holidaysOnClassDays({ cycle, slots: cycle.slots, holidays }) : [];

  let covered = null;
  if (cycle && (!partial || (value.firstClass && value.classCount !== ''))) {
    covered = planClasses({
      classes,
      plan: partial
        ? { kind: 'partial', from: value.firstClass, count: Number(value.classCount) }
        : { kind: 'full' },
    });
  }

  return (
    <div className="plan-editor">
      <Field label="Ciclo" error={fieldError(error, 'cycleId')}>
        {({ id, describedBy, invalid }) => (
          <select
            id={id}
            className="field__control"
            value={value.cycleId}
            aria-describedby={describedBy}
            aria-invalid={invalid}
            onChange={(e) => set({ cycleId: e.target.value, firstClass: '', classCount: '' })}
          >
            <option value="">{COPY.choose}</option>
            {cycles.map((c) => (
              <option key={c.id} value={c.id}>
                {`${monthLabel(cycleMonth(c))} · ${cycleRange(c)}`}
              </option>
            ))}
          </select>
        )}
      </Field>
      {cycle && (
        <p className="text-md plan-editor__note">
          {`${slotsText(cycle.slots)}. El ciclo tiene ${classes.length} clases.`}
        </p>
      )}
      <SegmentedControl
        legend="Plan"
        options={PLAN_OPTIONS}
        value={value.kind}
        onChange={(kind) => (kind === 'full'
          ? set({ kind, firstClass: '', classCount: '' }) : set({ kind }))}
      />
      {partial && (
        <div className="plan-editor__row">
          <Field label="Número de clases" error={fieldError(error, 'classCount')}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                className="field__control"
                type="number"
                min="1"
                step="1"
                value={value.classCount}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                onChange={(e) => set({ classCount: e.target.value === '' ? '' : Number(e.target.value) })}
              />
            )}
          </Field>
          <Field label="Primera clase" error={fieldError(error, 'firstClass')}>
            {({ id, describedBy, invalid }) => (
              <select
                id={id}
                className="field__control"
                value={value.firstClass}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                onChange={(e) => set({ firstClass: e.target.value })}
              >
                <option value="">{COPY.choose}</option>
                {firstDates.map((date) => (
                  <option key={date} value={date}>{classDateText(date)}</option>
                ))}
              </select>
            )}
          </Field>
        </div>
      )}
      {covered?.ok && (
        <div className="plan-editor__covered">
          <p className="plan-editor__covered-title">
            {`Clases que cubre el plan · ${covered.classes.length}`}
          </p>
          <ul
            className="plan-editor__classes"
            aria-label={`Clases que cubre el plan · ${covered.classes.length}`}
          >
            {covered.classes.map((c) => <li key={`${c.date}${c.startsAt}`}>{classDateText(c.date)}</li>)}
          </ul>
        </div>
      )}
      {covered && !covered.ok && (
        <p className="text-md plan-editor__error" role="alert">{PLAN_REFUSAL[covered.reason]}</p>
      )}
      {!covered && (
        <p className="text-md plan-editor__note">
          Elige el ciclo y la primera clase para ver las clases que cubre el plan.
        </p>
      )}
      {held.map((h) => (
        <p className="text-md plan-editor__note" key={h.day}>
          {`El ${classDateText(h.day).toLowerCase()} es feriado: no hay clase.`}
        </p>
      ))}
      {typeof error === 'string' && <p className="text-md plan-editor__error" role="alert">{error}</p>}
    </div>
  );
}

PlanEditor.propTypes = {
  courseId: PropTypes.string.isRequired,
  value: PropTypes.shape({
    cycleId: PropTypes.string,
    kind: PropTypes.oneOf(['full', 'partial']),
    firstClass: PropTypes.string,
    classCount: PropTypes.oneOfType([PropTypes.number, PropTypes.string]),
  }).isRequired,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.oneOfType([
    PropTypes.string,
    PropTypes.shape({
      cycleId: PropTypes.string, firstClass: PropTypes.string, classCount: PropTypes.string,
    }),
  ]),
};
