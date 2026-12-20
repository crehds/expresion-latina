import { missRows, outsideClashes } from './classPostponements';

describe('outsideClashes', () => {
  const rows = [
    {
      kind: 'course', label: 'Salsa · Básico', startsAt: '19:00', endsAt: '20:30',
    },
    {
      kind: 'rental', label: 'Alquiler', startsAt: '16:00', endsAt: '19:00',
    },
  ];

  it('ignores the slot the class leaves when it moves within its own day', () => {
    const own = { date: '2026-12-16', startsAt: '19:00', newDate: '2026-12-16' };
    expect(outsideClashes(rows, own)).toEqual([rows[1]]);
  });

  it('keeps every row when the class moves to another day', () => {
    const away = { date: '2026-12-16', startsAt: '19:00', newDate: '2026-12-19' };
    expect(outsideClashes(rows, away)).toEqual(rows);
  });
});

describe('missRows', () => {
  const students = [
    { personName: 'Ana', plans: [{ id: 'p-1' }] },
    { personName: 'Luis', plans: [{ id: 'p-2' }] },
  ];

  it('lists who was marked, pending until an agreement of this postponement exists', () => {
    const agreements = [
      { id: 'a-1', planId: 'p-2', postponementId: 'm-1' },
      { id: 'a-2', planId: 'p-1', postponementId: 'm-2' },
    ];
    expect(missRows({
      postponementId: 'm-1', planIds: ['p-2', 'p-1'], agreements, students,
    })).toEqual([
      {
        planId: 'p-1', personName: 'Ana', state: 'pending', agreement: null,
      },
      {
        planId: 'p-2', personName: 'Luis', state: 'agreed', agreement: agreements[0],
      },
    ]);
  });

  it('skips a plan that is not among the confirmed ones', () => {
    expect(missRows({
      postponementId: 'm-1', planIds: ['p-9'], agreements: [], students,
    })).toEqual([]);
  });
});
