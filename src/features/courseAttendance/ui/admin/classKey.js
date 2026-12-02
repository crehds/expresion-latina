/**
 * The identity of a course class as a pase libre confirmation writes it (`occurrenceKey`), so a
 * class can be matched to the confirmations made for it. Built with `occurrenceOn`, never by hand:
 * the room key is the one every confirmation carries. Null when the class has no usable room.
 */
import { occurrenceKey, occurrenceOn } from '../../../attendance/domain/occurrences';
import { weekdayOf } from '../../../../shared/limaCalendar';

export default function courseClassKey({
  course, rooms, date, startsAt, endsAt,
}) {
  try {
    return occurrenceKey(occurrenceOn({
      day: { weekday: weekdayOf(date) },
      slot: { start: startsAt, end: endsAt },
      genre: { id: course.genreId, name: '' },
      room: rooms.find((r) => r.id === course.roomId)?.name,
    }, date));
  } catch {
    return null;
  }
}
