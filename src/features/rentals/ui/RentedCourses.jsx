/**
 * The rented courses (S4, A4): for each, its month rows (`monthRows`, as the
 * course page) with the month's rent (the agreed monthly rent, else the hours
 * of its classes times the rate), what was paid and the status. "Pagos" opens
 * the payments of that month. Left out while no course is rented.
 *
 * shortcut: the hours counted are the cycle's, without cancelled dates; a
 * cancelled class of a rented course still counts until the admin agrees a
 * monthly rent.
 */
import PropTypes from 'prop-types';

import {
  Button, Card, DataTable, RowActions,
} from '../../../components';
import { monthRows } from '../../catalog/domain/monthRows';
import paymentStatus from '../domain/payments';
import { monthRentCents } from '../domain/rent';
import { money } from './RentPayments';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

export default function RentedCourses({
  courses, holidays, rates, terms, payments, today, onPay,
}) {
  if (courses.length === 0) return null;

  const tableOf = (course) => {
    const monthlyRent = terms.find((term) => term.courseId === course.id)?.monthlyRent ?? null;
    // A month split across two cycles is one row: its classes together, its rent and payments once.
    const byMonth = new Map();
    course.cycles
      .flatMap((cycle) => monthRows(cycle, holidays, {
        until: cycle.startsOn > today ? cycle.startsOn : today,
      }))
      .forEach((row) => {
        const seen = byMonth.get(row.month);
        byMonth.set(row.month, seen
          ? {
            ...seen,
            classes: [...seen.classes, ...row.classes],
            classCount: seen.classCount + row.classCount,
          }
          : row);
      });
    const rows = [...byMonth.values()]
      .map((row) => {
        const rentCents = monthRentCents({ monthlyRent, classes: row.classes }, rates);
        const monthPayments = payments.filter(
          (payment) => payment.courseId === course.id && payment.month?.slice(0, 7) === row.month,
        );
        return { ...row, rentCents, ...paymentStatus({ rentCents, payments: monthPayments }) };
      });
    const columns = [
      { key: 'month', header: copy.MONTH_HEADER, render: (row) => copy.monthLabel(row.month) },
      { key: 'classes', header: copy.CLASSES_HEADER, render: (row) => row.classCount },
      {
        key: 'rent', header: copy.RENT_HEADER, align: 'end', render: (row) => money(row.rentCents),
      },
      {
        key: 'paid', header: copy.SUMMARY_PAID, align: 'end', render: (row) => money(row.paidCents),
      },
      {
        key: 'status',
        header: copy.STATUS_HEADER,
        render: (row) => (row.status === 'paid' ? copy.PAID : copy.pendingStatus(money(row.remainingCents))),
      },
      {
        key: 'actions',
        header: copy.ACTIONS_HEADER,
        align: 'end',
        render: (row) => {
          const name = `${course.name} ${copy.monthLabel(row.month)}`;
          return (
            <RowActions>
              <Button
                size="sm"
                aria-label={`${copy.PAYMENTS} ${name}`}
                onClick={() => onPay({
                  courseId: course.id, month: row.month, name, rentCents: row.rentCents,
                })}
              >
                {copy.PAYMENTS}
              </Button>
            </RowActions>
          );
        },
      },
    ];
    return (
      <div key={course.id}>
        <h4 className="text-md rentals-section__title">{course.name}</h4>
        <DataTable
          caption={`${copy.COURSES_TITLE}: ${course.name}`}
          columns={columns}
          rows={rows}
          rowKey={(row) => row.month}
          emptyMessage={copy.NO_PAYMENTS}
        />
      </div>
    );
  };

  return <Card title={copy.COURSES_TITLE}>{courses.map(tableOf)}</Card>;
}

RentedCourses.propTypes = {
  courses: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired,
    name: PropTypes.string.isRequired,
    cycles: PropTypes.arrayOf(PropTypes.shape({})),
  })).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })).isRequired,
  rates: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  terms: PropTypes.arrayOf(PropTypes.shape({ courseId: PropTypes.string })).isRequired,
  payments: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  today: PropTypes.string.isRequired,
  onPay: PropTypes.func.isRequired,
};
