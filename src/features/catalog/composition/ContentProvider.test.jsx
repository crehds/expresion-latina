import { act, renderHook } from '@testing-library/react';
import PropTypes from 'prop-types';
import { useMemo } from 'react';

import BackendContext from '../../../shared/backend/BackendContext';
import { addDays, todayInLima, weekdayOf } from '../../../shared/limaCalendar';
import ContentProvider, { useContent } from './ContentProvider';

const ROWS = {
  genres: [{
    id: 'salsa', name: 'Salsa', kind: 'class', description: '', accent_color: null, video_ids: [], position: 1,
  }],
  teachers: [{
    id: 'ana', name: 'Ana Ruiz', short_name: 'Ana', image_key: null, bio: '', facebook_url: null, instagram_url: null, tiktok_url: null, birth_date: null, achievements: [], video_ids: [], position: 1,
  }],
  teacherGenres: [{ teacher_id: 'ana', genre_id: 'salsa', position: 1 }],
  holidays: [{ day: '2026-12-08', name: 'Inmaculada Concepción' }],
  rooms: [{ id: 'sala-1', name: 'Sala 1' }],
  courses: [{
    id: 'c1', genre_id: 'salsa', teacher_id: 'ana', room_id: 'sala-1', level: null, note: null, starts_on: '2020-01-06', ends_on: null,
  }],
  courseCycles: [{
    id: 'y1', course_id: 'c1', starts_on: '2020-01-06', ends_on: null,
  }],
  cycleSlots: [{
    id: 's1', cycle_id: 'y1', weekday: 1, starts_at: '19:00:00', ends_at: '20:00:00',
  }],
};

const wrapperFor = (services) => {
  function Wrapper({ children }) {
    const backend = useMemo(() => ({ enabled: services !== null, services }), []);
    return (
      <BackendContext.Provider value={backend}>
        <ContentProvider>{children}</ContentProvider>
      </BackendContext.Provider>
    );
  }
  Wrapper.propTypes = { children: PropTypes.node.isRequired };
  return Wrapper;
};

const servicesWith = (loadCatalog) => ({ catalog: { loadCatalog } });

describe('ContentProvider', () => {
  it('lists a course whose cycle starts tomorrow on tomorrow only (S13)', async () => {
    const today = todayInLima(new Date());
    const tomorrow = addDays(today, 1);
    const rows = {
      ...ROWS,
      courseCycles: [{
        id: 'y1', course_id: 'c1', starts_on: tomorrow, ends_on: null,
      }],
      cycleSlots: [{
        id: 's1', cycle_id: 'y1', weekday: weekdayOf(tomorrow), starts_at: '19:00:00', ends_at: '20:00:00',
      }],
    };
    const { result } = renderHook(() => useContent(), {
      wrapper: wrapperFor(servicesWith(async () => ({ ok: true, data: rows }))),
    });
    await act(async () => {});

    expect(result.current.getSessionsForDate(tomorrow).map((session) => session.genre.id)).toEqual(['salsa']);
    expect(result.current.getSessionsForDate(today)).toEqual([]);
    expect(result.current.getSessionsForWeekday(weekdayOf(tomorrow))).toHaveLength(1);
  });

  it('is loading until the catalog arrives, then ready with the pages\' content', async () => {
    const { result } = renderHook(() => useContent(), {
      wrapper: wrapperFor(servicesWith(async () => ({ ok: true, data: ROWS }))),
    });

    expect(result.current.status).toBe('loading');

    await act(async () => {});

    expect(result.current.status).toBe('ready');
    expect(result.current.classGenres.map((genre) => genre.name)).toEqual(['Salsa']);
    expect(result.current.teachers.map((teacher) => teacher.initials)).toEqual(['AR']);
    expect(result.current.getSessionsForWeekday(1).map((session) => session.genre.id)).toEqual(['salsa']);
    expect(result.current.holidays).toEqual([{ day: '2026-12-08', name: 'Inmaculada Concepción' }]);
  });

  it('keeps the static parts of the academy beside the database ones', async () => {
    const { result } = renderHook(() => useContent(), {
      wrapper: wrapperFor(servicesWith(async () => ({ ok: true, data: ROWS }))),
    });

    await act(async () => {});

    expect(result.current.studio.name).toBeTruthy();
    expect(result.current.days.length).toBeGreaterThan(0);
  });

  it('is an error, with no static fallback, when the backend is not configured', () => {
    const { result } = renderHook(() => useContent(), { wrapper: wrapperFor(null) });

    expect(result.current.status).toBe('error');
    expect(result.current.genres).toBeUndefined();
  });

  it('is an error when the catalog cannot be read, and retry loads it again', async () => {
    const loadCatalog = vi.fn()
      .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
      .mockResolvedValueOnce({ ok: true, data: ROWS });
    const { result } = renderHook(() => useContent(), {
      wrapper: wrapperFor(servicesWith(loadCatalog)),
    });

    await act(async () => {});
    expect(result.current.status).toBe('error');

    await act(async () => { result.current.retry(); });

    expect(loadCatalog).toHaveBeenCalledTimes(2);
    expect(result.current.status).toBe('ready');
  });

  it('is an error when the adapter rejects', async () => {
    const { result } = renderHook(() => useContent(), {
      wrapper: wrapperFor(servicesWith(async () => { throw new Error('boom'); })),
    });

    await act(async () => {});

    expect(result.current.status).toBe('error');
  });

  it('reads the catalog once however many components ask for it', async () => {
    const loadCatalog = vi.fn(async () => ({ ok: true, data: ROWS }));
    const { rerender } = renderHook(() => useContent(), {
      wrapper: wrapperFor(servicesWith(loadCatalog)),
    });

    await act(async () => {});
    rerender();

    expect(loadCatalog).toHaveBeenCalledTimes(1);
  });
});
