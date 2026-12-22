/** The month's indicators: attendance per course, students who miss and single classes. */
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import DataTable from '../../../components/DataTable/DataTable';
import { initialsOf } from '../../rentals/ui/rentersCopy';
import { monthRange } from '../../teacherPayments/domain/teacherMonth';
import { useBlock } from '../composition/usePanel';
import { absentStudents, courseAttendance, singleByGenre } from '../domain/panel';
import PanelBlock from './PanelBlock';
import * as copy from './panelCopy';

const table = (caption, columns, rows, rowKey) => (
  <div className="panel-table">
    <DataTable caption={caption} columns={columns} rows={rows} rowKey={rowKey} emptyMessage="" />
  </div>
);
const strong = (value) => <strong>{value}</strong>;

export function CourseAttendanceBlock({ services, month }) {
  const { loadCatalog, courseAttendance: attendance } = services;
  const block = useBlock(
    `attendance|${month}`,
    () => [loadCatalog(), attendance.summaries(monthRange(month))],
    (catalog, summaries) => courseAttendance({ catalog, summaries, now: new Date() }),
  );
  return (
    <PanelBlock title={copy.ATTENDANCE} lead={copy.ATTENDANCE_LEAD} block={block} what="la asistencia por curso">
      {(rows) => {
        const attended = rows.filter((r) => r.percent !== null);
        const empty = rows.length - attended.length;
        return (
          <>
            {rows.length === 0 && <p className="panel-block__body">{copy.NO_CLASSES}</p>}
            {attended.length > 0 && table(copy.attendanceCaption(month), [
              { key: 'name', header: copy.COURSE_HEADER, render: (r) => strong(r.name) },
              { key: 'classes', header: copy.CLASSES_HEADER, align: 'end' },
              { key: 'absences', header: copy.ABSENCES_HEADER, align: 'end' },
              {
                key: 'percent', header: copy.ATTENDANCE_HEADER, align: 'end', render: (r) => strong(copy.percent(r.percent)),
              },
            ], attended, (r) => r.courseId)}
            {empty > 0 && <p className="panel-block__note panel__muted">{copy.withoutStudents(empty)}</p>}
          </>
        );
      }}
    </PanelBlock>
  );
}

export function AbsentBlock({ services, month }) {
  const { loadCatalog, panelAdmin } = services;
  const block = useBlock(
    `absent|${month}`,
    () => [loadCatalog(), panelAdmin.absences(monthRange(month))],
    (catalog, rows) => absentStudents(rows, catalog),
  );
  return (
    <PanelBlock title={copy.ABSENT} lead={copy.ABSENT_LEAD} block={block} what="las faltas de los alumnos">
      {(people) => (people.length === 0 ? <p className="panel-block__body">{copy.NOBODY_ABSENT}</p> : (
        <ul className="panel-list">
          {people.map((person) => (
            <li key={person.personId}>
              <div className="panel-list__row">
                <span className="teacher-payments__avatar" aria-hidden="true">{initialsOf(person.name)}</span>
                <span className="panel-list__text">
                  <strong>{person.name}</strong>
                  <span className="panel__muted">{copy.coursesLine(person.courses)}</span>
                  <span className="panel__small">{copy.missedLine(person.absences, person.classes)}</span>
                </span>
                <Link className="button button--secondary button--sm" to={`/admin/people/${person.personId}?tab=attendance`} aria-label={copy.openAttendance(person.name)}>{copy.OPEN}</Link>
              </div>
            </li>
          ))}
        </ul>
      ))}
    </PanelBlock>
  );
}

export function SingleClassesBlock({ services, month, wide }) {
  const { singleClassesAdmin } = services;
  const block = useBlock(
    `singles|${month}`,
    () => [singleClassesAdmin.list('past')],
    (classes) => singleByGenre(classes, month),
  );
  return (
    <PanelBlock title={copy.SINGLES} lead={copy.SINGLES_LEAD} block={block} what="las clases sueltas">
      {(rows) => (rows.length === 0
        ? <p className="panel-block__body">{copy.NO_SINGLES}</p>
        : table(copy.singlesCaption(month), [
          { key: 'genre', header: copy.GENRE_HEADER, render: (r) => strong(r.genre) },
          // A phone has no room for it, as on the mockup.
          ...(wide ? [{ key: 'classes', header: copy.CLASSES_HEADER, align: 'end' }] : []),
          { key: 'signed', header: copy.SIGNED_HEADER, align: 'end' },
          { key: 'came', header: copy.CAME_HEADER, align: 'end' },
          {
            key: 'percent', header: copy.ATTENDANCE_HEADER, align: 'end', render: (r) => strong(copy.percent(r.percent)),
          },
        ], rows, (r) => r.genre))}
    </PanelBlock>
  );
}

const monthProps = { month: PropTypes.string.isRequired };

CourseAttendanceBlock.propTypes = {
  ...monthProps,
  services: PropTypes.shape({
    loadCatalog: PropTypes.func,
    courseAttendance: PropTypes.shape({ summaries: PropTypes.func }),
  }).isRequired,
};

AbsentBlock.propTypes = {
  ...monthProps,
  services: PropTypes.shape({
    loadCatalog: PropTypes.func,
    panelAdmin: PropTypes.shape({ absences: PropTypes.func }),
  }).isRequired,
};

SingleClassesBlock.propTypes = {
  ...monthProps,
  services: PropTypes.shape({
    singleClassesAdmin: PropTypes.shape({ list: PropTypes.func }),
  }).isRequired,
  wide: PropTypes.bool.isRequired,
};
