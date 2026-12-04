/**
 * The cycles of one course (odd/tasks/course-cycles S2, S4, S5, D5, D6), full
 * width on the detail page. Each cycle shows its month rows (`monthRows`; an
 * open cycle runs up to the current month): classes, monthly price, days and
 * times, holidays. A panel adds or edits a cycle with its dates, monthly price
 * and time ranges. "Agregar ciclo" proposes the next cycle from the last one
 * (`nextCycleFrom`), or a first one from the course start; an open last cycle
 * must be closed first. A clash with another course in the same room is a note,
 * never a block. `course.cycles` come from the page, which reloads them after
 * `onChanged()`.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, DataTable, RowActions, SlideOver, SlideOverActions,
} from '../../../components';
import { days } from '../../../data';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { firstCycle, holidaysInCycle } from '../domain/cycles';
import { monthRows, nextCycleFrom } from '../domain/monthRows';
import { slotClashes } from '../domain/slotClashes';
import { groupSlots, ungroupSlots } from '../domain/slotGroups';
import {
  CycleFields, SlotRange, blankGroup, cycleValues, groupErrors, toCycle, validateCycle,
} from './CourseForm';
import {
  ADD_CYCLE, ADD_RANGE, CANCEL, CLASH_WARNING, COLUMN_PRICE, COLUMN_SLOTS, CONFIRM_DELETE_CYCLE,
  CYCLE_CLASSES, CYCLE_HOLIDAYS, CYCLE_MONTH, CYCLE_MONTHS, CYCLES_TITLE, DELETE_COURSE,
  EDIT_COURSE, EDIT_CYCLE, ERRORS, HOLIDAYS_IN_CYCLE, MUST_CLOSE_CYCLE, NEW_CYCLE, NO_CYCLES,
  NO_HOLIDAYS, SAVE, classCount, clashText, cycleDates, errorMessage, formatPrice,
  holidaysText, lockText, monthLabel, summarizeSlots,
} from './coursesAdminCopy';

import './css/courses-admin.css';

/** The month rows of a cycle; an open one runs to today's month, or to its first. */
export const rowsOf = (cycle, holidays, today) => monthRows(cycle, holidays, {
  until: cycle.startsOn > today ? cycle.startsOn : today,
});

const dayName = (weekday) => days.find((d) => d.weekday === weekday)?.name ?? '';

// The typed slots keep the id of the stored slot with the same weekday and start.
const withIds = (slots, stored) => slots.map((slot) => {
  const existing = stored.find((s) => s.weekday === slot.weekday && s.startsAt === slot.startsAt);
  return existing ? { id: existing.id, ...slot } : slot;
});

/** A lock notice with the padlock the mockup draws before it. */
export function LockNote({ children }) {
  return (
    <p className="courses-admin__lock" role="status">
      <svg
        aria-hidden="true"
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <rect x="5" y="11" width="14" height="9" rx="2" />
        <path d="M8 11V8a4 4 0 0 1 8 0v3" />
      </svg>
      {children}
    </p>
  );
}

LockNote.propTypes = { children: PropTypes.node.isRequired };

const listShape = PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string }));
const holidaysShape = PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string }));

function CycleForm({
  initial, course, courses, holidays, today, onSubmit, onCancel,
}) {
  const [values, setValues] = useState(() => cycleValues(initial));
  const [groups, setGroups] = useState(
    () => (initial.slots.length ? groupSlots(initial.slots) : [blankGroup()]),
  );
  const [errors, setErrors] = useState({});
  const [problems, setProblems] = useState({});
  const [code, setCode] = useState(null);
  const [saving, setSaving] = useState(false);

  const setGroup = (index) => (next) => setGroups(
    (previous) => previous.map((g, i) => (i === index ? next : g)),
  );

  const typed = ungroupSlots(groups.filter((g) => g.startsAt && g.endsAt > g.startsAt));
  const { startsOn: badStart, endsOn: badEnd } = validateCycle(values, groups);
  const draft = { ...toCycle(values), slots: typed };
  const rows = badStart || badEnd ? [] : rowsOf(draft, holidays, today);
  const inside = rows.length
    ? holidaysInCycle({ startsOn: draft.startsOn, endsOn: rows[rows.length - 1].to }, holidays)
    : [];
  // Every cycle of every course, as slotClashes reads a course; this course's own are skipped.
  const others = courses.flatMap((other) => other.cycles.map((cycle) => ({
    ...cycle, id: other.id, roomId: other.roomId,
  })));
  const clashKey = (c) => `${c.courseId}-${c.weekday}-${c.startsAt}`;
  const typedClashes = badStart
    ? [] : slotClashes({ ...draft, id: course.id, roomId: course.roomId }, others);
  // Two cycles of one other course can report the same clash.
  const clashes = [...new Map(typedClashes.map((c) => [clashKey(c), c])).values()];
  const nameOf = (id) => courses.find((c) => c.id === id)?.name ?? id;

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    const found = validateCycle(values, groups);
    const slotProblems = groupErrors(groups);
    setErrors(found);
    setProblems(slotProblems);
    setCode(null);
    if (Object.keys(found).length > 0 || Object.keys(slotProblems).length > 0) return;
    setSaving(true);
    try {
      const result = await onSubmit({ cycle: toCycle(values), slots: ungroupSlots(groups) });
      if (!result.ok) setCode(result.code || RESULT_CODES.UNKNOWN);
    } catch {
      setCode(RESULT_CODES.UNKNOWN);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form className="courses-admin__form" noValidate aria-label="Ciclo" onSubmit={submit}>
      {code && <p className="courses-admin__alert" role="alert">{errorMessage(code)}</p>}
      <CycleFields values={values} errors={errors} onChange={setValues} />
      {groups.map((group, index) => (
        // eslint-disable-next-line react/no-array-index-key -- unsaved rows have no identity
        <div key={index} role="group" aria-label={`Rango ${index + 1}`}>
          <SlotRange
            group={group}
            problems={problems[index]}
            onChange={setGroup(index)}
            onRemove={() => setGroups((previous) => previous.filter((_, i) => i !== index))}
          />
        </div>
      ))}
      {errors.slots && <p className="courses-admin__alert" role="alert">{ERRORS.slots}</p>}
      <div>
        <Button size="sm" onClick={() => setGroups((previous) => [...previous, blankGroup()])}>
          {ADD_RANGE}
        </Button>
      </div>
      {rows.length > 0 && (
        <p className="text-md courses-admin__preview" role="status">
          {rows.map((row) => `${monthLabel(row.month)}: ${classCount(row.classCount)}`).join(' · ')}
          {inside.length > 0 && ` · ${HOLIDAYS_IN_CYCLE} ${holidaysText(inside)}`}
        </p>
      )}
      {clashes.length > 0 && (
        <div className="courses-admin__note">
          <p>{CLASH_WARNING}</p>
          <ul>
            {clashes.map((c) => (
              <li key={clashKey(c)}>
                {clashText(nameOf(c.courseId), dayName(c.weekday), c.startsAt, c.endsAt)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{SAVE}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

const courseShape = PropTypes.shape({
  id: PropTypes.string,
  roomId: PropTypes.string,
  startsOn: PropTypes.string,
  cycles: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string, startsOn: PropTypes.string })),
});

CycleForm.propTypes = {
  initial: PropTypes.shape({
    startsOn: PropTypes.string,
    slots: PropTypes.arrayOf(PropTypes.shape({ weekday: PropTypes.number })),
  }).isRequired,
  course: courseShape.isRequired,
  courses: listShape.isRequired,
  holidays: holidaysShape.isRequired,
  today: PropTypes.string.isRequired,
  onSubmit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default function CourseCycles({
  course, courses, holidays, today, coursesAdmin, onChanged,
}) {
  const [open, setOpen] = useState(null); // null | { kind: 'new' | 'edit', cycle }
  const [mustClose, setMustClose] = useState(false);
  const [deleteFailure, setDeleteFailure] = useState(null);
  // The counts of each cycle the database refused to touch, by cycle id (S9).
  const [locks, setLocks] = useState({});
  const { cycles } = course;

  const add = () => {
    const last = cycles[cycles.length - 1];
    const proposal = last
      ? nextCycleFrom(last)
      : { ...firstCycle(course.startsOn), monthlyPrice: null, slots: [] };
    setMustClose(!proposal);
    if (proposal) setOpen({ kind: 'new', cycle: proposal });
  };

  const save = async ({ cycle, slots }) => {
    const editing = open.kind === 'edit';
    let result = editing
      ? await coursesAdmin.updateCycle(open.cycle.id, cycle)
      : await coursesAdmin.createCycle(course.id, { ...cycle, slots });
    if (editing && result.ok) {
      result = await coursesAdmin.saveSlots(open.cycle.id, withIds(slots, open.cycle.slots));
    }
    if (result.ok) setOpen(null);
    if (result.code === RESULT_CODES.IN_USE && result.detail) {
      setLocks((previous) => ({ ...previous, [open.cycle.id]: result.detail }));
      setOpen(null);
    }
    // A partial edit leaves earlier statements applied, so show what is stored.
    if (result.ok || editing) await onChanged();
    return result;
  };

  const remove = async (cycle) => {
    // eslint-disable-next-line no-alert -- the same confirmation as the teachers screen
    if (!window.confirm(CONFIRM_DELETE_CYCLE)) return;
    const result = await coursesAdmin.removeCycle(cycle.id);
    setDeleteFailure(result.ok ? null : result);
    if (result.code === RESULT_CODES.IN_USE && result.detail) {
      setLocks((previous) => ({ ...previous, [cycle.id]: result.detail }));
    }
    if (result.ok) await onChanged();
  };

  const columns = [
    { key: 'month', header: CYCLE_MONTH, render: (row) => monthLabel(row.month) },
    { key: 'classes', header: CYCLE_CLASSES, render: (row) => classCount(row.classCount) },
    {
      key: 'price', header: COLUMN_PRICE, align: 'end', render: (row) => formatPrice(row.monthlyPrice),
    },
    { key: 'slots', header: COLUMN_SLOTS, render: (row) => summarizeSlots(row.slots, days) },
    {
      key: 'holidays',
      header: CYCLE_HOLIDAYS,
      render: (row) => {
        const inside = holidaysInCycle({ startsOn: row.from, endsOn: row.to }, holidays);
        return inside.length > 0 ? holidaysText(inside) : NO_HOLIDAYS;
      },
    },
  ];

  return (
    <section className="course-cycles" aria-label={CYCLES_TITLE}>
      <div className="course-cycles__header">
        <h3 className="heading-xs course-cycles__title">{CYCLES_TITLE}</h3>
        <Button variant="primary" onClick={add}>{ADD_CYCLE}</Button>
      </div>
      {mustClose && <p className="courses-admin__note" role="status">{MUST_CLOSE_CYCLE}</p>}
      {deleteFailure && !deleteFailure.detail && (
        <p className="courses-admin__alert" role="alert">{errorMessage(deleteFailure.code)}</p>
      )}
      {cycles.length === 0 && <p>{NO_CYCLES}</p>}
      {cycles.map((cycle) => (
        <div key={cycle.id}>
          <div className="course-cycles__header">
            <p className="text-md courses-admin__preview">{cycleDates(cycle)}</p>
            {locks[cycle.id] && <LockNote>{lockText(locks[cycle.id])}</LockNote>}
            {/* A locked cycle shows its notice, not the buttons the database refuses. */}
            <div className={locks[cycle.id] ? 'course-cycles__actions--locked' : undefined}>
              <RowActions>
                <Button size="sm" disabled={Boolean(locks[cycle.id])} aria-label={`${EDIT_CYCLE} del ${formatDateOnlyOrNull(cycle.startsOn)}`} onClick={() => setOpen({ kind: 'edit', cycle })}>
                  {EDIT_COURSE}
                </Button>
                <Button size="sm" variant="ghost" disabled={Boolean(locks[cycle.id])} aria-label={`Eliminar ciclo del ${formatDateOnlyOrNull(cycle.startsOn)}`} onClick={() => remove(cycle)}>
                  {DELETE_COURSE}
                </Button>
              </RowActions>
            </div>
          </div>
          <DataTable
            caption={`${CYCLE_MONTHS}: ${cycleDates(cycle)}`}
            rows={rowsOf(cycle, holidays, today)}
            rowKey={(row) => row.month}
            emptyMessage={NO_HOLIDAYS}
            columns={columns}
          />
        </div>
      ))}
      <SlideOver
        open={Boolean(open)}
        title={open?.kind === 'edit' ? EDIT_CYCLE : NEW_CYCLE}
        onClose={() => setOpen(null)}
      >
        {open && (
          <CycleForm
            key={open.cycle.id ?? 'new'}
            initial={open.cycle}
            course={course}
            courses={courses}
            holidays={holidays}
            today={today}
            onSubmit={save}
            onCancel={() => setOpen(null)}
          />
        )}
      </SlideOver>
    </section>
  );
}

CourseCycles.propTypes = {
  /** The course with its `cycles`, oldest first, each with its `slots`. */
  course: courseShape.isRequired,
  /** Every course with its cycles, for the clash note. */
  courses: listShape.isRequired,
  holidays: holidaysShape.isRequired,
  /** Today's Lima date (ISO). */
  today: PropTypes.string.isRequired,
  onChanged: PropTypes.func.isRequired,
  coursesAdmin: PropTypes.shape({
    createCycle: PropTypes.func,
    updateCycle: PropTypes.func,
    saveSlots: PropTypes.func,
    removeCycle: PropTypes.func,
  }).isRequired,
};
