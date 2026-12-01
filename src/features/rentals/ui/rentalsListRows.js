/**
 * The rows of Lista: one per rental, a repeating one included. Its rent, month and
 * state come from the same helpers as the detail panel, so both say the same.
 */
import { days } from '../../../data';
import { formatDateOnly } from '../../../shared/dateOnly';
import paymentStatus from '../domain/payments';
import { toCents } from '../domain/rent';
import { money } from './RentPayments';
import { monthRowsOf, nameOf, recurringName } from './recurringView';
import * as copy from './rentalsAdminCopy';
import { weekOrder } from '../../catalog/ui/coursesAdminCopy';
import * as detail from './rentalDetailCopy';
import * as listCopy from './rentalsListCopy';

const hhmm = (time) => time.slice(0, 5);

// The month the row speaks of: this one, else the next one that starts, else the last.
function monthOf(rows, today) {
  const current = today.slice(0, 7);
  return rows.find((row) => row.month === current)
    ?? rows.find((row) => row.month > current)
    ?? rows[rows.length - 1];
}

function singleRow(rental, payments) {
  let stateText;
  if (rental.cancelledAt) {
    stateText = copy.cancelledStatus(rental.cancelReason);
  } else {
    const { remainingCents, extraCents, status } = paymentStatus({
      rentCents: toCents(rental.rent),
      payments: payments.filter((payment) => payment.rentalId === rental.id),
    });
    if (status === 'overpaid') stateText = copy.overpaid(money(extraCents));
    else stateText = status === 'paid' ? copy.PAID : detail.owes(money(remainingCents));
  }
  return {
    key: `rental-${rental.id}`,
    kind: 'rental',
    id: rental.id,
    name: nameOf(rental),
    who: nameOf(rental),
    repeats: false,
    whenText: `${formatDateOnly(rental.date)}, ${copy.timeRange(hhmm(rental.startsAt), hhmm(rental.endsAt))}`,
    rentText: copy.formatPrice(rental.rent),
    stateText,
  };
}

function recurringRow(recurring, { data, today }) {
  const own = data.cancellations.filter((c) => c.recurringRentalId === recurring.id);
  const row = monthOf(monthRowsOf({
    recurring, own, rates: data.rates, payments: data.payments, today,
  }), today);
  const dayNames = days
    .filter((day) => recurring.weekdays.includes(day.weekday))
    .sort((a, b) => weekOrder(a.weekday) - weekOrder(b.weekday))
    .map((day) => day.name);
  const month = row && copy.monthLabel(row.month).split(' ')[0];
  let stateText = '';
  if (recurring.cancelledFrom && recurring.cancelledFrom <= today) {
    stateText = copy.cancelledStatus(recurring.cancelReason);
  } else if (row) {
    if (row.status === 'overpaid') stateText = listCopy.monthOverpaid(month, money(row.extraCents));
    else if (row.status === 'paid') stateText = listCopy.monthPaid(month);
    else stateText = listCopy.monthOwes(month, money(row.remainingCents));
    if (row.proratedText) stateText = `${stateText} · ${row.proratedText}`;
  }
  const agreed = recurring.monthlyRent !== null && recurring.monthlyRent !== undefined;
  let rentText = '';
  if (agreed) rentText = listCopy.agreedRent(copy.formatPrice(recurring.monthlyRent));
  else if (row) rentText = money(row.rentCents);
  return {
    key: `recurring-${recurring.id}`,
    kind: 'recurring',
    id: recurring.id,
    name: recurringName(recurring),
    who: recurring.renterName ?? '',
    repeats: true,
    whenText: listCopy.repeatingWhen(dayNames, hhmm(recurring.startsAt), hhmm(recurring.endsAt)),
    rentText,
    stateText,
  };
}

const hasDatesFrom = (recurring, today) => (!recurring.endsOn || recurring.endsOn >= today)
  && (!recurring.cancelledFrom || recurring.cancelledFrom > today);

/** `when`: 'upcoming' | 'past'. Repeating rentals come first, then single ones by date. */
// eslint-disable-next-line import/prefer-default-export -- one named export
export function listRows({ data, today, when }) {
  const upcoming = when === 'upcoming';
  const singles = data.rentals
    .filter((rental) => (upcoming ? rental.date >= today : rental.date < today))
    .sort((a, b) => (upcoming ? 1 : -1)
      * (a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt)))
    .map((rental) => singleRow(rental, data.payments));
  const repeating = data.recurringRentals
    .filter((recurring) => hasDatesFrom(recurring, today) === upcoming)
    .map((recurring) => recurringRow(recurring, { data, today }));
  return [...repeating, ...singles];
}
