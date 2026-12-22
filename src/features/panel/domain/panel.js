/**
 * The figures of the monitoring panel (odd/tasks/monitoring-panel S2). Pure: each takes what an
 * adapter read and reuses the rule of the screen that owns the figure. Money is in cents.
 */
import { addDays, limaInstant } from '../../../shared/limaCalendar';
import { affectedPlans } from '../../catalog/domain/cancellationAgreements';
import { missRows } from '../../catalog/domain/classPostponements';
import { sessionsOnDates } from '../../catalog/domain/academyRows';
import { freeGaps, occupancyOf } from '../../rentals/domain/occupancy';
import { toMinutes } from '../../rentals/domain/openingHours';
import paymentStatus from '../../rentals/domain/payments';
import { occurrencesOf } from '../../rentals/domain/recurrence';
import { toCents } from '../../rentals/domain/rent';
import { classNameOf } from '../../rentals/ui/rentalsAdminCopy';
import { refundedCents } from '../../rentals/domain/agreements';
import { monthRowsOf } from '../../rentals/ui/recurringView';
import { days as weekDays } from '../../../data';

const sum = (items, value) => items.reduce((total, item) => total + value(item), 0);
const percentOf = (part, whole) => (whole ? Math.round((part / whole) * 100) : null);
const hhmm = (time) => time.slice(0, 5);

const courseNameIn = (rows) => (courseId) => {
  const course = rows.courses.find((c) => c.id === courseId);
  const genre = rows.genres.find((g) => g.id === course?.genre_id);
  return genre ? classNameOf(genre.name, course.level) : 'Curso fuera del catálogo';
};

/** The next seven days of the room, counted as Calendario counts them. */
export function salonWeek({
  rows, rentals, recurringRentals, cancellations, today, days = weekDays,
}) {
  // shortcut: the first room, Calendario's default; a second room needs its own block.
  const room = rows.rooms[0];
  if (!room) return [];
  const dates = Array.from({ length: 7 }, (_, offset) => addDays(today, offset));
  const { sessions, timeSlots } = sessionsOnDates(rows, { dates, days });
  const rented = [...rentals, ...occurrencesOf(recurringRentals, cancellations, dates)];
  return dates.map((date) => {
    const taken = occupancyOf({
      date, room, sessions, timeSlots, rentals: rented, singleClasses: rows.singleClassOffers ?? [],
    });
    const gaps = freeGaps(taken);
    return {
      date,
      holiday: rows.holidays.find((h) => h.day === date)?.name ?? null,
      classes: taken.filter((item) => item.kind === 'class').length,
      rentals: taken.filter((item) => item.kind === 'rental').length,
      gaps,
      freeMinutes: sum(gaps, (gap) => toMinutes(gap.endsAt) - toMinutes(gap.startsAt)),
    };
  });
}

/** What was paid to teachers for the month (`payments` are that month's). */
export const teacherTotal = (payments) => ({
  cents: sum(payments, (p) => toCents(p.amount)),
  teachers: new Set(payments.map((p) => p.teacherId)).size,
});

/**
 * The rent of the month, as Lista counts it: single rentals dated in it and the month row of
 * each repeating one. A rent with no rate has no amount, so only what was paid of it counts.
 * A cancelled rental owes nothing, but what stayed of its payments was collected: `paidCents`
 * is what was paid less what was returned in the agreements of those rentals and months.
 */
export function rentFigures({ data, month, today }) {
  const singles = data.rentals
    .filter((r) => r.date.startsWith(month) && !r.cancelledAt)
    .map((r) => ({
      renterId: r.renterId,
      dates: 1,
      rentCents: toCents(r.rent),
      ...paymentStatus({
        rentCents: toCents(r.rent), payments: data.payments.filter((p) => p.rentalId === r.id),
      }),
    }));
  const repeating = data.recurringRentals.flatMap((recurring) => monthRowsOf({
    recurring,
    own: data.cancellations.filter((c) => c.recurringRentalId === recurring.id),
    rates: data.rates,
    payments: data.payments,
    today,
  })
    .filter((row) => row.month === month)
    .map((row) => ({ ...row, renterId: recurring.renterId, dates: row.dates.length })));
  const all = [...singles, ...repeating];
  const inMonth = data.rentals.filter((r) => r.date.startsWith(month));
  const cancelled = new Set(inMonth.filter((r) => r.cancelledAt).map((r) => r.id));
  const kept = data.payments.filter((p) => cancelled.has(p.rentalId));
  const ids = new Set(inMonth.map((r) => r.id));
  const refunds = data.agreements.filter((a) => a.amount
    && (a.rentalId ? ids.has(a.rentalId) : a.month.startsWith(month)));
  const refundCents = refundedCents(refunds);
  return {
    rentCents: sum(all, (r) => r.rentCents ?? 0),
    paidCents: sum(all, (r) => r.paidCents) + sum(kept, (p) => toCents(p.amount)) - refundCents,
    refundCents,
    refunds: refunds.length,
    owedCents: sum(all, (r) => r.remainingCents ?? 0),
    dates: sum(all, (r) => r.dates),
    renters: new Set(all.filter((r) => r.remainingCents > 0).map((r) => r.renterId)).size,
  };
}

/**
 * Attendance per course over the classes already ended (`summaries` are class_summaries of the
 * month), lowest first; a course with nobody enrolled has no percentage and goes last.
 */
export function courseAttendance({ summaries, catalog, now }) {
  const endOf = (s) => limaInstant(s.newDate ?? s.date, s.newEndsAt ?? s.endsAt);
  const ended = summaries.filter((s) => endOf(s) <= now);
  const nameOf = courseNameIn(catalog);
  return [...new Set(ended.map((s) => s.courseId))]
    .map((courseId) => {
      const own = ended.filter((s) => s.courseId === courseId);
      const enrolled = sum(own, (s) => s.enrolled);
      const absences = sum(own, (s) => s.absences);
      return {
        courseId,
        name: nameOf(courseId),
        classes: own.length,
        absences,
        percent: percentOf(enrolled - absences, enrolled),
      };
    })
    .sort((a, b) => (a.percent ?? 101) - (b.percent ?? 101) || a.name.localeCompare(b.name));
}

/** One row per student from the rows per course, most absences first. */
export function absentStudents(rows, catalog) {
  const nameOf = courseNameIn(catalog);
  const people = new Map();
  rows.forEach((row) => {
    const person = people.get(row.personId) ?? {
      personId: row.personId, name: row.name, courses: [], absences: 0, classes: 0,
    };
    if (row.absences) person.courses.push(nameOf(row.courseId));
    person.absences += row.absences;
    person.classes += row.classes;
    people.set(row.personId, person);
  });
  return [...people.values()]
    .sort((a, b) => b.absences - a.absences || a.name.localeCompare(b.name));
}

/** The ended single classes of the month by genre: confirmed sign-ups against who came. */
export function singleByGenre(classes, month) {
  const own = classes.filter((c) => c.day.startsWith(month));
  return [...new Set(own.map((c) => c.genreName))]
    .map((genre) => {
      const rows = own.filter((c) => c.genreName === genre);
      const signed = sum(rows, (c) => c.confirmed);
      const came = sum(rows, (c) => c.attended);
      return {
        genre, classes: rows.length, signed, came, percent: percentOf(came, signed),
      };
    })
    .sort((a, b) => b.signed - a.signed || a.genre.localeCompare(b.genre));
}

/**
 * The agreements still to record, one row per course: cancelled classes (as `affectedPlans` says)
 * and postponed ones someone was marked for (`misses`: postponement id -> plan ids). `rows` are
 * the catalog's; `subscriptions` the details, of which only confirmed ones count.
 */
export function pendingAgreements({
  rows, agreements, misses, subscriptions,
}) {
  // No names: only the count is shown.
  const students = subscriptions
    .filter((s) => s.status === 'confirmed')
    .map((s) => ({ personName: '', plans: s.plans }));
  const nameOf = courseNameIn(rows);
  const keyOf = (c) => ({
    id: c.id, courseId: c.course_id, date: c.date, startsAt: hhmm(c.starts_at),
  });
  return rows.courses.flatMap((course) => {
    const cycles = rows.courseCycles.filter((c) => c.course_id === course.id).map((c) => ({
      id: c.id,
      startsOn: c.starts_on,
      endsOn: c.ends_on,
      slots: rows.cycleSlots.filter((s) => s.cycle_id === c.id).map((s) => ({
        weekday: s.weekday, startsAt: hhmm(s.starts_at), endsAt: hhmm(s.ends_at),
      })),
    }));
    const cancellations = rows.classCancellations.filter((c) => c.course_id === course.id)
      .map(keyOf);
    const cancelled = cancellations.map((cancellation) => ({
      ...cancellation,
      count: affectedPlans({
        cancellation,
        cycles,
        holidays: rows.holidays,
        cancellations,
        agreements,
        subscriptions: students,
        courseEndsOn: course.ends_on ?? null,
      }).filter((p) => p.state === 'pending').length,
      to: `/admin/courses/${course.id}`,
    }));
    const moved = rows.classPostponements.filter((m) => m.course_id === course.id).map(keyOf)
      .map((m) => ({
        ...m,
        count: missRows({
          postponementId: m.id, planIds: misses.get(m.id) ?? [], agreements, students,
        }).filter((r) => r.state === 'pending').length,
        // The course page opens a postponed class's agreements from this.
        to: `/admin/courses/${course.id}?acuerdos=${m.date}T${m.startsAt}`,
      }));
    const open = [...cancelled, ...moved].filter((c) => c.count > 0)
      .sort((a, b) => a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt));
    if (!open.length) return [];
    return [{
      courseId: course.id,
      name: nameOf(course.id),
      count: sum(open, (c) => c.count),
      dates: [...new Set(open.map((c) => c.date))],
      to: open[0].to,
    }];
  });
}
