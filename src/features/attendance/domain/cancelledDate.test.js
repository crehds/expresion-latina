/*
 * A cancelled class date leaves its confirmations behind (odd/tasks/business-model-d2-rentals
 * S7): the schedule drops the date, so the admin attendance page lists them under
 * "Clases que cambiaron: a quién avisar". This pins the whole path, from the catalog
 * rows to the comparison the page makes.
 */
import academy from '../../../data/academy.json';
import { readyContent } from '../../catalog/composition/ContentProvider';
import rowsToAcademy from '../../catalog/domain/academyRows';
import { expectedOccurrenceKeys, flagScheduleMismatch } from './scheduleMatch';

const TODAY = '2026-12-07';
const NEXT_WEEK = '2026-12-14';

const rows = (classCancellations) => ({
  genres: [{
    id: 'salsa', name: 'Salsa', kind: 'class', description: '', accent_color: null, video_ids: [], position: 1,
  }],
  teachers: [{
    id: 'a', name: 'Ana', short_name: 'A', image_key: null, bio: '', facebook_url: null, instagram_url: null, tiktok_url: null, birth_date: null, achievements: [], video_ids: [], position: 1,
  }],
  teacherGenres: [{ teacher_id: 'a', genre_id: 'salsa', position: 1 }],
  holidays: [],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  courses: [{
    id: 'c1', genre_id: 'salsa', teacher_id: 'a', room_id: 'sala-1', level: null, note: null, starts_on: '2026-11-02', ends_on: null,
  }],
  courseCycles: [{
    id: 'y1', course_id: 'c1', starts_on: '2026-11-02', ends_on: null,
  }],
  cycleSlots: [{
    id: 's1', cycle_id: 'y1', weekday: 1, starts_at: '19:00:00', ends_at: '20:30:00',
  }],
  classCancellations,
});

const confirmation = (classDate) => ({
  memberId: 'm1',
  classDate,
  startTime: '19:00',
  endTime: '20:30',
  genreId: 'salsa',
  roomKey: 'sala-1',
  genreName: 'Salsa',
  roomLabel: 'Sala 1',
});

function compare(classCancellations) {
  // The same composition as ContentProvider: the static content, then the mapped rows.
  const mapped = rowsToAcademy(rows(classCancellations), { today: TODAY, days: academy.days });
  const { getSessionsForDate } = readyContent({ ...academy, ...mapped });
  const expected = expectedOccurrenceKeys(getSessionsForDate, TODAY, NEXT_WEEK);
  return flagScheduleMismatch([confirmation(TODAY), confirmation(NEXT_WEEK)], expected);
}

describe('the confirmations of a cancelled class date', () => {
  it('are listed as a class that changed, and the other dates still match', () => {
    const { mismatched, byOccurrence } = compare([
      { course_id: 'c1', date: TODAY, starts_at: '19:00:00' },
    ]);

    expect(mismatched).toEqual([confirmation(TODAY)]);
    expect([...byOccurrence.keys()]).toEqual([`${NEXT_WEEK}|19:00|salsa|sala-1`]);
  });

  it('all match when no date is cancelled', () => {
    expect(compare([]).mismatched).toEqual([]);
  });
});
