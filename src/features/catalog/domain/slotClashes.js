/**
 * Slots of a course that collide with another course (S8): same room, same
 * weekday, overlapping times, and course date ranges that meet. An open end
 * date means the course is ongoing. The screen shows these as a warning and
 * never blocks saving; the rental conflict check comes in delivery 2.
 *
 * Times are 'HH:MM' and dates ISO strings, so both compare as text.
 *
 * @param {{ id?: string, roomId: string, startsOn: string, endsOn?: string|null,
 *   slots: Array<{ weekday: number, startsAt: string, endsAt: string }> }} course
 * @param {Array<object>} others the same shape, each with an `id`
 * @returns {Array<{ courseId: string, weekday: number, startsAt: string, endsAt: string }>}
 */
export function slotClashes(course, others) {
  const meets = (other) => (
    other.id !== course.id
    && other.roomId === course.roomId
    && (!other.endsOn || other.endsOn >= course.startsOn)
    && (!course.endsOn || course.endsOn >= other.startsOn)
  );
  return others.filter(meets).flatMap((other) => course.slots
    .filter((slot) => other.slots.some((theirs) => (
      theirs.weekday === slot.weekday
      && theirs.startsAt < slot.endsAt
      && slot.startsAt < theirs.endsAt
    )))
    .map((slot) => ({
      courseId: other.id, weekday: slot.weekday, startsAt: slot.startsAt, endsAt: slot.endsAt,
    })));
}

export default slotClashes;
