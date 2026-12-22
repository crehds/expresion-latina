/** What occupies a room on one date, for the rental form and "Postergar". */
import { days } from '../../../data';
import { sessionsOnDates } from '../../catalog/domain/academyRows';
import { clashLine } from '../../singleClasses/domain/admin/classModel';
import { firstClash, occupancyOf } from '../domain/occupancy';
import { occurrencesOf } from '../domain/recurrence';
import * as copy from './rentalsAdminCopy';

/** The first clash of `slot` (`{ startsAt, endsAt }`), a cancelled date leaving its room free. */
export function dateClash({
  rows, rentals, recurringRentals, cancellations, room, date, slot, ignoreId, singleClasses,
}) {
  const { sessions, timeSlots } = sessionsOnDates(rows, { dates: [date], days });
  return firstClash(
    slot,
    occupancyOf({
      date,
      room,
      sessions,
      timeSlots,
      rentals: [...rentals, ...occurrencesOf(recurringRentals, cancellations, [date])],
      singleClasses,
    }),
    { ignoreId },
  );
}

export const classNameIn = (rows) => (session) => copy.classNameOf(
  rows.genres.find((g) => g.id === session.genreId)?.name ?? session.genreId,
  session.level,
);

export function clashWords(clash, rows) {
  const { startsAt, endsAt, source } = clash;
  if (clash.kind === 'rental') return copy.clashWithRental(source.renterName ?? '', startsAt, endsAt);
  if (source.single) {
    return clashLine({
      kind: 'single', label: source.name, startsAt, endsAt,
    });
  }
  return copy.clashWithClass(classNameIn(rows)(source), startsAt, endsAt);
}
