/**
 * The cycles of one course (S4, S5, S7) as a table, full width on the detail
 * page. "Agregar ciclo" proposes the first cycle of the course, or the calendar
 * month after the latest one, in a small panel where the admin can change both
 * dates (moving the start earlier is allowed). The class count and the holidays
 * inside a cycle are always computed from the rules in domain/cycles.js, never
 * stored or recomputed here. `cycles` come from the page, which reloads them
 * after `onChanged()`.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, DataTable, Field, SlideOver,
} from '../../../components';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { isIsoDate } from '../../../shared/limaCalendar';
import {
  cycleSessions, firstCycle, holidaysInCycle, nextCycle,
} from '../domain/cycles';
import {
  ADD_CYCLE, CANCEL, CONFIRM_DELETE_CYCLE, CYCLE_CLASSES, CYCLE_COLUMN, CYCLE_DATES_ERROR,
  CYCLE_ENDS, CYCLE_HOLIDAYS, CYCLE_STARTS, CYCLES_TITLE, DELETE_COURSE, EDIT_COURSE, EDIT_CYCLE,
  HOLIDAYS_IN_CYCLE, NEW_CYCLE, NO_CYCLES, NO_HOLIDAYS, SAVE, classCount, errorMessage,
} from './coursesAdminCopy';

import './css/courses-admin.css';

const cut = (slot) => ({
  weekday: slot.weekday, startsAt: slot.startsAt.slice(0, 5), endsAt: slot.endsAt.slice(0, 5),
});

const holidayText = (h) => `${formatDateOnlyOrNull(h.day)} (${h.name})`;
const datesOf = (cycle) => `Del ${formatDateOnlyOrNull(cycle.startsOn)} al ${formatDateOnlyOrNull(cycle.endsOn)}`;

/** The class count and the holidays inside a cycle of a course. */
export function cycleFacts({
  cycle, course, slots, holidays,
}) {
  return {
    sessions: cycleSessions({
      cycle, slots: slots.map(cut), holidays, courseEndsOn: course.endsOn,
    }),
    inside: holidaysInCycle(cycle, holidays),
  };
}

const shape = { course: PropTypes.shape({ endsOn: PropTypes.string }).isRequired };

function Facts({
  cycle, course, slots, holidays,
}) {
  const { sessions, inside } = cycleFacts({
    cycle, course, slots, holidays,
  });
  return (
    <>
      <span>{classCount(sessions.length)}</span>
      {inside.length > 0 && <span>{` · ${HOLIDAYS_IN_CYCLE} ${inside.map(holidayText).join(', ')}`}</span>}
    </>
  );
}

Facts.propTypes = {
  cycle: PropTypes.shape({ startsOn: PropTypes.string, endsOn: PropTypes.string }).isRequired,
  slots: PropTypes.arrayOf(PropTypes.shape({ startsAt: PropTypes.string })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  ...shape,
};

function CycleForm({
  initial, course, slots, holidays, onSubmit, onCancel,
}) {
  const [values, setValues] = useState(initial);
  const [code, setCode] = useState(null);
  const [invalid, setInvalid] = useState(false);
  const [saving, setSaving] = useState(false);
  const valid = isIsoDate(values.startsOn) && isIsoDate(values.endsOn)
    && values.endsOn >= values.startsOn;
  const set = (field) => (event) => setValues(
    (previous) => ({ ...previous, [field]: event.target.value }),
  );

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setInvalid(!valid);
    setCode(null);
    if (!valid) return;
    setSaving(true);
    const result = await onSubmit({ startsOn: values.startsOn, endsOn: values.endsOn });
    setSaving(false);
    if (!result.ok) setCode(result.code);
  };

  return (
    <form className="courses-admin__form" noValidate aria-label="Ciclo" onSubmit={submit}>
      {code && <p className="courses-admin__alert" role="alert">{errorMessage(code)}</p>}
      <Field label={CYCLE_STARTS}>
        {({ id }) => <input id={id} className="field__control" type="date" value={values.startsOn} onChange={set('startsOn')} />}
      </Field>
      <Field label={CYCLE_ENDS} error={invalid ? CYCLE_DATES_ERROR : undefined}>
        {({ id, describedBy }) => <input id={id} className="field__control" type="date" value={values.endsOn} aria-describedby={describedBy} onChange={set('endsOn')} />}
      </Field>
      {valid && (
        <p className="courses-admin__preview" role="status">
          <Facts cycle={values} course={course} slots={slots} holidays={holidays} />
        </p>
      )}
      <div className="courses-admin__actions">
        <Button type="submit" variant="primary" disabled={saving}>{SAVE}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </div>
    </form>
  );
}

CycleForm.propTypes = {
  initial: PropTypes.shape({ startsOn: PropTypes.string, endsOn: PropTypes.string }).isRequired,
  slots: PropTypes.arrayOf(PropTypes.shape({ startsAt: PropTypes.string })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  ...shape,
};

export default function CourseCycles({
  course, slots, holidays, cycles, coursesAdmin, onChanged,
}) {
  const [open, setOpen] = useState(null); // null | { kind: 'new' } | { kind: 'edit', cycle }
  const [deleteCode, setDeleteCode] = useState(null);

  const proposal = () => {
    const latest = cycles[cycles.length - 1];
    return latest ? nextCycle(latest) : firstCycle(course.startsOn);
  };

  const save = async (values) => {
    const result = open.kind === 'edit'
      ? await coursesAdmin.updateCycle(open.cycle.id, values)
      : await coursesAdmin.createCycle(course.id, values);
    if (result.ok) {
      setOpen(null);
      await onChanged();
    }
    return result;
  };

  const remove = async (cycle) => {
    // eslint-disable-next-line no-alert -- the same confirmation as the teachers screen
    if (!window.confirm(CONFIRM_DELETE_CYCLE)) return;
    const result = await coursesAdmin.removeCycle(cycle.id);
    setDeleteCode(result.ok ? null : result.code);
    if (result.ok) await onChanged();
  };

  const rows = cycles.map((cycle) => ({
    ...cycle,
    ...cycleFacts({
      cycle, course, slots, holidays,
    }),
  }));

  return (
    <section className="course-cycles" aria-label={CYCLES_TITLE}>
      <div className="course-cycles__header">
        <h3 className="heading-xs course-cycles__title">{CYCLES_TITLE}</h3>
        <Button variant="primary" onClick={() => setOpen({ kind: 'new' })}>{ADD_CYCLE}</Button>
      </div>
      {deleteCode && <p className="courses-admin__alert" role="alert">{errorMessage(deleteCode)}</p>}
      <DataTable
        caption={CYCLES_TITLE}
        rows={rows}
        rowKey={(cycle) => cycle.id}
        emptyMessage={NO_CYCLES}
        columns={[
          { key: 'dates', header: CYCLE_COLUMN, render: datesOf },
          { key: 'classes', header: CYCLE_CLASSES, render: (c) => classCount(c.sessions.length) },
          {
            key: 'holidays',
            header: CYCLE_HOLIDAYS,
            render: (c) => (c.inside.length > 0 ? c.inside.map(holidayText).join(', ') : NO_HOLIDAYS),
          },
          {
            key: 'actions',
            header: '',
            render: (cycle) => (
              <div className="courses-admin__actions">
                <Button size="sm" aria-label={`${EDIT_CYCLE} del ${formatDateOnlyOrNull(cycle.startsOn)}`} onClick={() => setOpen({ kind: 'edit', cycle })}>
                  {EDIT_COURSE}
                </Button>
                <Button size="sm" variant="ghost" aria-label={`Eliminar ciclo del ${formatDateOnlyOrNull(cycle.startsOn)}`} onClick={() => remove(cycle)}>
                  {DELETE_COURSE}
                </Button>
              </div>
            ),
          },
        ]}
      />
      <SlideOver
        open={Boolean(open)}
        title={open?.kind === 'edit' ? EDIT_CYCLE : NEW_CYCLE}
        onClose={() => setOpen(null)}
      >
        {open && (
          <CycleForm
            key={open.cycle?.id ?? 'new'}
            initial={open.kind === 'edit' ? open.cycle : proposal()}
            course={course}
            slots={slots}
            holidays={holidays}
            onSubmit={save}
            onCancel={() => setOpen(null)}
          />
        )}
      </SlideOver>
    </section>
  );
}

CourseCycles.propTypes = {
  course: PropTypes.shape({
    id: PropTypes.string,
    startsOn: PropTypes.string,
    endsOn: PropTypes.string,
  }).isRequired,
  slots: PropTypes.arrayOf(PropTypes.shape({ startsAt: PropTypes.string })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  cycles: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  onChanged: PropTypes.func.isRequired,
  coursesAdmin: PropTypes.shape({
    createCycle: PropTypes.func,
    updateCycle: PropTypes.func,
    removeCycle: PropTypes.func,
  }).isRequired,
};
