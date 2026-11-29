/**
 * The cycles of one course (S4, S5, S7). "Agregar ciclo" proposes the first
 * cycle of the course, or the calendar month after the latest one; the admin can
 * change both dates before saving (moving the start earlier is allowed). The
 * class count and the holidays inside a cycle are always computed from the
 * rules in domain/cycles.js, never stored or recomputed here.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useId, useState,
} from 'react';

import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { isIsoDate } from '../../../shared/limaCalendar';
import {
  cycleSessions, firstCycle, holidaysInCycle, nextCycle,
} from '../domain/cycles';
import {
  ADD_CYCLE, CANCEL, CYCLE_DATES_ERROR, CYCLE_ENDS, CYCLE_STARTS, CYCLES_TITLE, DELETE_COURSE,
  EDIT_COURSE, HOLIDAYS_IN_CYCLE, LOAD_ERROR, NO_CYCLES, SAVE, classCount, errorMessage,
} from './coursesAdminCopy';

import './css/courses-admin.css';

const cut = (slot) => ({
  weekday: slot.weekday, startsAt: slot.startsAt.slice(0, 5), endsAt: slot.endsAt.slice(0, 5),
});

function Summary({
  cycle, course, slots, holidays,
}) {
  const inside = holidaysInCycle(cycle, holidays);
  const count = cycleSessions({
    cycle, slots: slots.map(cut), holidays, courseEndsOn: course.endsOn,
  }).length;
  return (
    <>
      <span>{classCount(count)}</span>
      {inside.length > 0 && (
        <span>
          {` · ${HOLIDAYS_IN_CYCLE} ${inside.map((h) => `${formatDateOnlyOrNull(h.day)} (${h.name})`).join(', ')}`}
        </span>
      )}
    </>
  );
}

const shape = { course: PropTypes.shape({ endsOn: PropTypes.string }).isRequired };
Summary.propTypes = {
  cycle: PropTypes.shape({ startsOn: PropTypes.string, endsOn: PropTypes.string }).isRequired,
  slots: PropTypes.arrayOf(PropTypes.shape({ startsAt: PropTypes.string })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  ...shape,
};

function CycleForm({
  initial, course, slots, holidays, onSubmit, onCancel,
}) {
  const startId = useId();
  const endId = useId();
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
    const result = await onSubmit(values);
    setSaving(false);
    if (!result.ok) setCode(result.code);
  };

  return (
    <form className="courses-admin__form" noValidate aria-label="Ciclo" onSubmit={submit}>
      {code && <p className="courses-admin__alert" role="alert">{errorMessage(code)}</p>}
      <div className="courses-admin__field">
        <label className="courses-admin__label" htmlFor={startId}>{CYCLE_STARTS}</label>
        <input id={startId} className="courses-admin__input" type="date" value={values.startsOn} onChange={set('startsOn')} />
      </div>
      <div className="courses-admin__field">
        <label className="courses-admin__label" htmlFor={endId}>{CYCLE_ENDS}</label>
        <input id={endId} className="courses-admin__input" type="date" value={values.endsOn} onChange={set('endsOn')} />
      </div>
      {invalid && <p className="courses-admin__error">{CYCLE_DATES_ERROR}</p>}
      {valid && (
        <p className="courses-admin__preview" role="status">
          <Summary cycle={values} course={course} slots={slots} holidays={holidays} />
        </p>
      )}
      <div className="courses-admin__actions">
        <button type="submit" className="courses-admin__button courses-admin__button--primary" disabled={saving}>{SAVE}</button>
        <button type="button" className="courses-admin__button" disabled={saving} onClick={onCancel}>{CANCEL}</button>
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
  course, slots, holidays, coursesAdmin,
}) {
  const [cycles, setCycles] = useState(null);
  const [failed, setFailed] = useState(false);
  const [open, setOpen] = useState(null); // null | { kind: 'new' } | { kind: 'edit', cycle }
  const [deleteCode, setDeleteCode] = useState(null);

  const reload = useCallback(async () => {
    const result = await coursesAdmin.listCycles(course.id);
    setFailed(!result.ok);
    if (result.ok) setCycles(result.data);
  }, [coursesAdmin, course.id]);

  useEffect(() => { reload(); }, [reload]);

  const proposal = () => {
    const latest = cycles?.[cycles.length - 1];
    return latest ? nextCycle(latest) : firstCycle(course.startsOn);
  };

  const save = async (values) => {
    const result = open.kind === 'edit'
      ? await coursesAdmin.updateCycle(open.cycle.id, values)
      : await coursesAdmin.createCycle(course.id, values);
    if (result.ok) {
      setOpen(null);
      await reload();
    }
    return result;
  };

  const remove = async (cycle) => {
    const result = await coursesAdmin.removeCycle(cycle.id);
    setDeleteCode(result.ok ? null : result.code);
    if (result.ok) await reload();
  };

  return (
    <section className="courses-admin__cycles" aria-label={`${CYCLES_TITLE}: ${course.name}`}>
      <h3 className="heading-xs courses-admin__subtitle">{CYCLES_TITLE}</h3>
      {failed && <p className="courses-admin__alert" role="alert">{LOAD_ERROR}</p>}
      {deleteCode && <p className="courses-admin__alert" role="alert">{errorMessage(deleteCode)}</p>}
      {cycles && cycles.length === 0 && <p>{NO_CYCLES}</p>}
      <ul className="courses-admin__list">
        {(cycles ?? []).map((cycle) => (
          <li key={cycle.id} className="courses-admin__item">
            <span>{`Del ${formatDateOnlyOrNull(cycle.startsOn)} al ${formatDateOnlyOrNull(cycle.endsOn)} · `}</span>
            <Summary cycle={cycle} course={course} slots={slots} holidays={holidays} />
            <div className="courses-admin__actions">
              <button type="button" className="courses-admin__button" onClick={() => setOpen({ kind: 'edit', cycle })}>{EDIT_COURSE}</button>
              <button type="button" className="courses-admin__button" onClick={() => remove(cycle)}>{DELETE_COURSE}</button>
            </div>
          </li>
        ))}
      </ul>
      {open ? (
        <CycleForm
          key={open.cycle?.id ?? 'new'}
          initial={open.kind === 'edit' ? open.cycle : proposal()}
          course={course}
          slots={slots}
          holidays={holidays}
          onSubmit={save}
          onCancel={() => setOpen(null)}
        />
      ) : (
        cycles && (
          <button type="button" className="courses-admin__button courses-admin__button--primary" onClick={() => setOpen({ kind: 'new' })}>
            {ADD_CYCLE}
          </button>
        )
      )}
    </section>
  );
}

CourseCycles.propTypes = {
  course: PropTypes.shape({
    id: PropTypes.string,
    name: PropTypes.string,
    startsOn: PropTypes.string,
    endsOn: PropTypes.string,
  }).isRequired,
  slots: PropTypes.arrayOf(PropTypes.shape({ startsAt: PropTypes.string })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  coursesAdmin: PropTypes.shape({
    listCycles: PropTypes.func,
    createCycle: PropTypes.func,
    updateCycle: PropTypes.func,
    removeCycle: PropTypes.func,
  }).isRequired,
};
