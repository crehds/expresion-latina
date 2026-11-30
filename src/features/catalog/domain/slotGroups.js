/**
 * Weekly slots shown as one row per time range with weekday chips (S15).
 * Weekdays are 0 = Sunday .. 6 = Saturday and display Monday first.
 */
const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];
const dayRank = (weekday) => WEEK_ORDER.indexOf(weekday);
const hhmm = (time) => time.slice(0, 5);

/**
 * @param {Array<{ weekday: number, startsAt: string, endsAt: string }>} slots
 * @returns {Array<{ startsAt: string, endsAt: string, weekdays: number[] }>}
 */
export function groupSlots(slots) {
  const groups = new Map();
  slots.forEach(({ weekday, startsAt, endsAt }) => {
    const [start, end] = [hhmm(startsAt), hhmm(endsAt)];
    const key = `${start}-${end}`;
    if (!groups.has(key)) groups.set(key, { startsAt: start, endsAt: end, weekdays: [] });
    const { weekdays } = groups.get(key);
    if (!weekdays.includes(weekday)) weekdays.push(weekday);
  });
  return [...groups.values()]
    .map((group) => ({
      ...group, weekdays: [...group.weekdays].sort((a, b) => dayRank(a) - dayRank(b)),
    }))
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt) || a.endsAt.localeCompare(b.endsAt));
}

/**
 * @param {Array<{ startsAt: string, endsAt: string, weekdays: number[] }>} groups
 * @returns {Array<{ weekday: number, startsAt: string, endsAt: string }>}
 */
export function ungroupSlots(groups) {
  return groups
    .flatMap(({ startsAt, endsAt, weekdays }) => weekdays.map((weekday) => ({
      weekday, startsAt: hhmm(startsAt), endsAt: hhmm(endsAt),
    })))
    .sort((a, b) => (
      dayRank(a.weekday) - dayRank(b.weekday) || a.startsAt.localeCompare(b.startsAt)
    ));
}

/**
 * What blocks saving a set of groups: no weekday, an end that is not after the
 * start, or a weekday + start already used by an earlier group (the table's
 * unique key is course + weekday + starts_at).
 *
 * @returns {Array<{ index: number, problem: 'no-weekday'|'bad-range'|'duplicate' }>}
 */
export function slotGroupProblems(groups) {
  const seen = new Set();
  return groups.flatMap(({ startsAt, endsAt, weekdays }, index) => {
    const found = [];
    if (weekdays.length === 0) found.push({ index, problem: 'no-weekday' });
    if (hhmm(endsAt) <= hhmm(startsAt)) found.push({ index, problem: 'bad-range' });
    const keys = weekdays.map((weekday) => `${weekday}-${hhmm(startsAt)}`);
    if (keys.some((key) => seen.has(key))) found.push({ index, problem: 'duplicate' });
    keys.forEach((key) => seen.add(key));
    return found;
  });
}
