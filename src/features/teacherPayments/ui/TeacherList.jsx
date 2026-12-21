/**
 * The month by teacher: a table when `wide`, cards on a phone, its total, and the
 * folded teachers with no classes and no payments, who can be opened too.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button } from '../../../components';
import { initialsOf } from '../../rentals/ui/rentersCopy';
import * as copy from './teacherPaymentsCopy';

const money = (cents) => copy.formatPrice(cents / 100);
const muted = (text) => <span className="teacher-payments__muted">{text}</span>;
const avatar = (name) => <span className="teacher-payments__avatar" aria-hidden="true">{initialsOf(name)}</span>;
const chevron = (className) => (
  <svg
    className={className}
    aria-hidden="true"
    width="18"
    height="18"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="2"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <path d="M9 18l6-6-6-6" />
  </svg>
);

const openButton = (row, onOpen) => (
  <Button size="sm" aria-label={copy.openLabel(row.name)} onClick={() => onOpen(row)}>{copy.OPEN}</Button>
);

function Table({
  rows, totals, month, onOpen,
}) {
  return (
    <div className="teacher-table">
      <table>
        <caption className="sr-only">{copy.tableCaption(month)}</caption>
        <thead>
          <tr>
            <th scope="col">{copy.TEACHER_HEADER}</th>
            <th scope="col">{copy.COURSE_HEADER}</th>
            <th scope="col">{copy.SINGLE_HEADER}</th>
            <th scope="col" className="teacher-table__end">{copy.paidHeader(month)}</th>
            <th scope="col" className="teacher-table__end">{copy.ACTIONS_HEADER}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.id}>
              <th scope="row">
                <span className="teacher-payments__who">
                  {avatar(row.name)}
                  {row.name}
                </span>
              </th>
              <td>
                {row.courseCount || muted(copy.NONE)}
                {row.replacedCount > 0 && (
                  <span className="teacher-table__sub">{copy.replacedCount(row.replacedCount)}</span>
                )}
              </td>
              <td>
                {row.singleCount
                  ? copy.singles(row.singleCount, row.singleMinutes) : muted(copy.NONE)}
              </td>
              <td className="teacher-table__end">
                {row.payments.length
                  ? <strong>{money(row.paidCents)}</strong> : muted(copy.NO_PAYMENTS_YET)}
              </td>
              <td className="teacher-table__end">{openButton(row, onOpen)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <th scope="row">{copy.totalOf(month)}</th>
            <td>{totals.courseCount || muted(copy.NONE)}</td>
            <td>
              {totals.singleCount
                ? copy.singles(totals.singleCount, totals.singleMinutes) : muted(copy.NONE)}
            </td>
            <td className="teacher-table__end">{money(totals.paidCents)}</td>
            <td>{null}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

function Cards({
  rows, totals, month, onOpen,
}) {
  return (
    <>
      <p className="teacher-payments__total">
        {muted(copy.totalPaidIn(month))}
        <strong>{money(totals.paidCents)}</strong>
      </p>
      <ul className="teacher-cards" aria-label={copy.tableCaption(month)}>
        {rows.map((row) => (
          <li key={row.id}>
            <button type="button" className="teacher-cards__card" onClick={() => onOpen(row)}>
              {avatar(row.name)}
              <span className="teacher-cards__text">
                <span className="teacher-cards__name">{row.name}</span>
                {row.courseCount > 0
                  && <span>{copy.courseLine(row.courseCount, row.replacedCount)}</span>}
                {row.singleCount > 0
                  && <span>{copy.singleLine(row.singleCount, row.singleMinutes)}</span>}
                <span className={`teacher-cards__pill${row.payments.length ? ' teacher-cards__pill--paid' : ''}`}>
                  {copy.paidPill(row.payments.length ? row.paidCents : null)}
                </span>
              </span>
              {chevron('teacher-cards__chevron')}
            </button>
          </li>
        ))}
      </ul>
    </>
  );
}

function Idle({
  rows, month, wide, onOpen,
}) {
  const [open, setOpen] = useState(false);
  return (
    <section className="teacher-idle">
      <h3 className="teacher-idle__heading">
        <button type="button" className="teacher-idle__toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span>{copy.idleTitle(rows.length)}</span>
          {chevron('teacher-idle__chevron')}
        </button>
      </h3>
      {open && (
        <ul className="teacher-idle__list" aria-label={copy.idleLabel(month)}>
          {rows.map((row) => (
            <li key={row.id}>
              {wide ? (
                <span className="teacher-idle__row">
                  {avatar(row.name)}
                  <span className="teacher-idle__name">{row.name}</span>
                  {openButton(row, onOpen)}
                </span>
              ) : (
                <button type="button" className="teacher-idle__row teacher-idle__row--button" onClick={() => onOpen(row)}>
                  <span className="teacher-idle__name">{row.name}</span>
                  {chevron('teacher-cards__chevron')}
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function TeacherList({ data, wide, onOpen }) {
  const month = copy.monthName(data.month);
  const View = wide ? Table : Cards;
  return (
    <>
      {data.rows.length === 0 && <p className="teacher-payments__muted">{copy.NO_TEACHERS}</p>}
      {data.rows.length > 0 && data.active.length === 0 && (
        <p className="teacher-payments__muted">{copy.nothingIn(month)}</p>
      )}
      {data.active.length > 0 && (
        <View rows={data.active} totals={data.totals} month={month} onOpen={onOpen} />
      )}
      {data.idle.length > 0 && (
        <Idle rows={data.idle} month={month} wide={wide} onOpen={onOpen} />
      )}
    </>
  );
}

const rowShape = PropTypes.shape({
  id: PropTypes.string,
  name: PropTypes.string,
  courseCount: PropTypes.number,
  replacedCount: PropTypes.number,
  singleCount: PropTypes.number,
  singleMinutes: PropTypes.number,
  paidCents: PropTypes.number,
  payments: PropTypes.arrayOf(PropTypes.shape({})),
});
const viewProps = {
  rows: PropTypes.arrayOf(rowShape).isRequired,
  totals: PropTypes.shape({
    courseCount: PropTypes.number,
    singleCount: PropTypes.number,
    singleMinutes: PropTypes.number,
    paidCents: PropTypes.number,
  }).isRequired,
  month: PropTypes.string.isRequired,
  onOpen: PropTypes.func.isRequired,
};
Table.propTypes = viewProps;
Cards.propTypes = viewProps;
Idle.propTypes = {
  rows: PropTypes.arrayOf(rowShape).isRequired,
  month: PropTypes.string.isRequired,
  wide: PropTypes.bool.isRequired,
  onOpen: PropTypes.func.isRequired,
};
TeacherList.propTypes = {
  data: PropTypes.shape({
    month: PropTypes.string,
    rows: PropTypes.arrayOf(rowShape),
    active: PropTypes.arrayOf(rowShape),
    idle: PropTypes.arrayOf(rowShape),
    totals: PropTypes.shape({}),
  }).isRequired,
  wide: PropTypes.bool.isRequired,
  onOpen: PropTypes.func.isRequired,
};
