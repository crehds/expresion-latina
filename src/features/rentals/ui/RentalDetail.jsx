/**
 * The detail of a rental in the right-hand panel (odd/tasks/admin-shell-rentals-ux
 * S5, S7): when it is, what it costs, its public text and note, and the actions the
 * old lists offered. A repeating rental also shows its months with their payments
 * and its coming dates, with cancel and restore. Everything it does goes through
 * the `workspace` it is given (what `useRentalsWorkspace()` gives); a panel it opens
 * (payments, the form, the cancel form) replaces it.
 */
import PropTypes from 'prop-types';
import { useId, useState } from 'react';

import { Button, SlideOverActions } from '../../../components';
import { days } from '../../../data';
import { formatDateOnly } from '../../../shared/dateOnly';
import { weekOrder } from '../../catalog/ui/coursesAdminCopy';
import paymentStatus from '../domain/payments';
import { defaultRentCents, toCents } from '../domain/rent';
import { money } from './RentPayments';
import {
  monthRowsOf, nameOf, recurringName, upcomingDatesOf,
} from './recurringView';
import * as copy from './rentalsAdminCopy';
import * as detail from './rentalDetailCopy';

import './css/rental-detail.css';

const VISIBLE_DATES = 4;
const hhmm = (time) => time.slice(0, 5);

function Facts({ facts }) {
  return (
    <dl className="rental-detail__facts">
      {facts.filter(([, value]) => value).map(([label, value]) => (
        <div key={label} className="rental-detail__fact">
          <dt className="rental-detail__label">{label}</dt>
          <dd className="rental-detail__value">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

Facts.propTypes = { facts: PropTypes.arrayOf(PropTypes.arrayOf(PropTypes.node)).isRequired };

function monthState(row) {
  if (row.status === 'overpaid') return copy.overpaid(money(row.extraCents));
  return row.status === 'paid' ? copy.PAID : detail.owes(money(row.remainingCents));
}

function Months({
  recurring, name, own, workspace: { data, today, openPayments },
}) {
  const titleId = useId();
  const rows = monthRowsOf({
    recurring, own, rates: data.rates, payments: data.payments, today,
  });
  return (
    <section className="rental-detail__section" aria-labelledby={titleId}>
      <h3 className="heading-xs" id={titleId}>{detail.MONTHS_TITLE}</h3>
      {rows.length === 0 ? <p className="text-md">{copy.NO_PAYMENTS}</p> : (
        <ul className="rental-detail__list">
          {rows.map((row) => {
            const label = `${name} ${copy.monthLabel(row.month)}`;
            return (
              <li key={row.month} className="rental-detail__item">
                <div className="rental-detail__item-text">
                  <span className="rental-detail__item-title">{copy.monthLabel(row.month)}</span>
                  <span className="text-sm">{detail.monthLine(row.classCount, money(row.rentCents), money(row.paidCents), row.proratedText)}</span>
                </div>
                <span className="rental-detail__state">
                  {monthState(row)}
                </span>
                <Button
                  size="sm"
                  aria-label={`${copy.PAYMENTS} ${label}`}
                  onClick={() => openPayments({
                    kind: 'recurring', recurringId: recurring.id, month: row.month, name: label, rentCents: row.rentCents,
                  })}
                >
                  {copy.PAYMENTS}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

const workspaceShape = PropTypes.shape({
  data: PropTypes.shape({
    rates: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    payments: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
    cancellations: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  }).isRequired,
  today: PropTypes.string.isRequired,
  act: PropTypes.func.isRequired,
  admin: PropTypes.shape({
    restoreRecurringDate: PropTypes.func.isRequired,
    restoreRecurringRental: PropTypes.func.isRequired,
    removeRecurringRental: PropTypes.func.isRequired,
    restoreRental: PropTypes.func.isRequired,
    removeRental: PropTypes.func.isRequired,
  }).isRequired,
  openRental: PropTypes.func.isRequired,
  openPayments: PropTypes.func.isRequired,
  openCancel: PropTypes.func.isRequired,
});
const recurringShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  roomId: PropTypes.string,
  renterName: PropTypes.string,
  weekdays: PropTypes.arrayOf(PropTypes.number).isRequired,
  startsAt: PropTypes.string.isRequired,
  endsAt: PropTypes.string.isRequired,
  startsOn: PropTypes.string.isRequired,
  endsOn: PropTypes.string,
  monthlyRent: PropTypes.number,
  publicTitle: PropTypes.string,
  note: PropTypes.string,
  cancelledFrom: PropTypes.string,
  cancelReason: PropTypes.string,
});
const rentalShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  renterName: PropTypes.string,
  date: PropTypes.string.isRequired,
  startsAt: PropTypes.string.isRequired,
  endsAt: PropTypes.string.isRequired,
  rent: PropTypes.number,
  publicTitle: PropTypes.string,
  note: PropTypes.string,
  cancelledAt: PropTypes.string,
  cancelReason: PropTypes.string,
});

Months.propTypes = {
  workspace: workspaceShape.isRequired,
  recurring: recurringShape.isRequired,
  name: PropTypes.string.isRequired,
  own: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
};

function Dates({
  recurring, own, workspace: {
    today, act, admin, openCancel,
  },
}) {
  const titleId = useId();
  const [all, setAll] = useState(false);
  const rows = upcomingDatesOf({ recurring, own, today });
  const shown = all ? rows : rows.slice(0, VISIBLE_DATES);
  return (
    <section className="rental-detail__section" aria-labelledby={titleId}>
      <h3 className="heading-xs" id={titleId}>{detail.DATES_TITLE}</h3>
      {rows.length === 0 ? <p className="text-md">{copy.NO_UPCOMING}</p> : (
        <ul className="rental-detail__list">
          {shown.map((row) => {
            const date = formatDateOnly(row.date);
            return (
              <li key={row.date} className="rental-detail__item">
                <div className="rental-detail__item-text">
                  <span className="rental-detail__item-title">{date}</span>
                  <span className="text-sm">
                    {row.cancellation
                      ? copy.cancelledStatus(row.cancellation.reason)
                      : copy.timeRange(row.startsAt, row.endsAt)}
                  </span>
                </div>
                {row.cancellation ? (
                  <Button size="sm" aria-label={copy.restoreDateLabel(date)} onClick={() => act(() => admin.restoreRecurringDate(row.cancellation.id))}>{copy.RESTORE}</Button>
                ) : (
                  <Button size="sm" aria-label={copy.cancelDateLabel(date)} onClick={() => openCancel({ kind: 'date', id: recurring.id, date: row.date })}>{copy.CANCEL_DATE}</Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      {!all && rows.length > VISIBLE_DATES && (
        <Button size="sm" onClick={() => setAll(true)}>{detail.SEE_ALL_DATES}</Button>
      )}
    </section>
  );
}

Dates.propTypes = {
  workspace: workspaceShape.isRequired,
  recurring: recurringShape.isRequired,
  own: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
};

// "S/ 40.00 por hora, S/ 80.00 por fecha", or the agreed monthly rent.
function costOf(recurring, rates) {
  if (recurring.monthlyRent !== null && recurring.monthlyRent !== undefined) {
    return detail.monthlyCost(copy.formatPrice(recurring.monthlyRent));
  }
  const own = rates.filter((rate) => rate.roomId === recurring.roomId);
  const perDate = defaultRentCents(
    { startsAt: hhmm(recurring.startsAt), endsAt: hhmm(recurring.endsAt) },
    own,
  );
  const hourly = own.find(
    (rate) => rate.startsAt <= recurring.startsAt && recurring.startsAt < rate.endsAt,
  );
  return perDate === null || !hourly
    ? copy.NO_PRICE
    : detail.hourlyCost(copy.formatPrice(hourly.hourlyPrice), money(perDate));
}

/** The actions at the panel's bottom; `cancelled` swaps "Cancelar alquiler" for "Restaurar". */
function Actions({
  cancelled, canEdit, onEdit, onCancel, onRestore, onRemove,
}) {
  return (
    <SlideOverActions>
      {canEdit && <Button onClick={onEdit}>{copy.EDIT}</Button>}
      {cancelled
        ? <Button onClick={onRestore}>{copy.RESTORE}</Button>
        : <Button onClick={onCancel}>{copy.CANCEL_RENTAL}</Button>}
      <Button variant="danger" onClick={onRemove}>{copy.DELETE}</Button>
    </SlideOverActions>
  );
}

Actions.propTypes = {
  cancelled: PropTypes.bool.isRequired,
  canEdit: PropTypes.bool.isRequired,
  onEdit: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  onRestore: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
};

function confirmed(text) {
  // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
  return window.confirm(text);
}

export function RecurringDetail({ recurring, workspace }) {
  const {
    data, act, admin, openRental, openCancel,
  } = workspace;
  const own = data.cancellations.filter((c) => c.recurringRentalId === recurring.id);
  const dayNames = days
    .filter((day) => recurring.weekdays.includes(day.weekday))
    .sort((a, b) => weekOrder(a.weekday) - weekOrder(b.weekday))
    .map((day) => day.name);
  return (
    <div className="rental-detail text-md">
      <p className="rental-detail__pill">{copy.REPEATS_LABEL}</p>
      <Facts
        facts={[
          [detail.WHEN_LABEL, detail.repeatingWhen(
            dayNames,
            hhmm(recurring.startsAt),
            hhmm(recurring.endsAt),
          )],
          [detail.SINCE_LABEL, detail.since(
            formatDateOnly(recurring.startsOn),
            recurring.endsOn && formatDateOnly(recurring.endsOn),
          )],
          [detail.COST_LABEL, costOf(recurring, data.rates)],
          [detail.PUBLIC_LABEL, recurring.publicTitle ?? copy.PUBLIC_DEFAULT],
          [detail.NOTE_LABEL, recurring.note],
        ]}
      />
      {recurring.cancelledFrom && (
        <p className="text-md" role="status">
          {copy.cancelledSince(formatDateOnly(recurring.cancelledFrom), recurring.cancelReason)}
        </p>
      )}
      <Months
        recurring={recurring}
        name={recurringName(recurring)}
        own={own}
        workspace={workspace}
      />
      <Dates recurring={recurring} own={own} workspace={workspace} />
      <Actions
        cancelled={Boolean(recurring.cancelledFrom)}
        canEdit
        onEdit={() => openRental(recurring.id)}
        onCancel={() => openCancel({ kind: 'recurring', id: recurring.id })}
        onRestore={() => act(() => admin.restoreRecurringRental(recurring.id))}
        onRemove={() => {
          if (confirmed(copy.confirmDeleteRepeating(recurringName(recurring)))) {
            act(() => admin.removeRecurringRental(recurring.id));
          }
        }}
      />
    </div>
  );
}

RecurringDetail.propTypes = {
  recurring: recurringShape.isRequired,
  workspace: workspaceShape.isRequired,
};

export function SingleDetail({ rental, workspace }) {
  const {
    data, act, admin, openRental, openPayments, openCancel,
  } = workspace;
  const state = rental.cancelledAt
    ? copy.cancelledStatus(rental.cancelReason)
    : (() => {
      const { remainingCents, extraCents, status } = paymentStatus({
        rentCents: toCents(rental.rent),
        payments: data.payments.filter((payment) => payment.rentalId === rental.id),
      });
      if (status === 'overpaid') return copy.overpaid(money(extraCents));
      return status === 'paid' ? copy.PAID : copy.pendingStatus(money(remainingCents));
    })();
  const date = formatDateOnly(rental.date);
  return (
    <div className="rental-detail text-md">
      <Facts
        facts={[
          [detail.WHEN_LABEL, detail.singleWhen(date, hhmm(rental.startsAt), hhmm(rental.endsAt))],
          [detail.COST_LABEL, detail.rentAndState(copy.formatPrice(rental.rent), state)],
          [detail.PUBLIC_LABEL, rental.publicTitle ?? copy.PUBLIC_DEFAULT],
          [detail.NOTE_LABEL, rental.note],
        ]}
      />
      <div>
        <Button size="sm" aria-label={`${copy.PAYMENTS} ${nameOf(rental)}`} onClick={() => openPayments({ kind: 'rental', id: rental.id })}>{copy.PAYMENTS}</Button>
      </div>
      <Actions
        cancelled={Boolean(rental.cancelledAt)}
        canEdit={!rental.cancelledAt}
        onEdit={() => openRental(rental.id)}
        onCancel={() => openCancel({ kind: 'rental', id: rental.id })}
        onRestore={() => act(() => admin.restoreRental(rental.id))}
        onRemove={() => {
          if (confirmed(copy.confirmDeleteRental(date))) act(() => admin.removeRental(rental.id));
        }}
      />
    </div>
  );
}

SingleDetail.propTypes = { rental: rentalShape.isRequired, workspace: workspaceShape.isRequired };
