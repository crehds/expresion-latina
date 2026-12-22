import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import fakeClient, { withCode } from '../../subscriptions/adapters/fakeClient.testutil';
import { createCourseAttendanceAdapter } from './courseAttendanceAdapter';

const adapterWith = (answers) => {
  const fake = fakeClient(answers);
  return { adapter: createCourseAttendanceAdapter(async () => fake.client), ...fake };
};

describe('createCourseAttendanceAdapter', () => {
  describe('summaries', () => {
    it('asks for the classes of a range and reads their counts, with times as HH:MM', async () => {
      const { adapter, statements } = adapterWith([{
        data: [{
          course_id: 'c-1', class_date: '2026-12-07', starts_at: '19:00:00', ends_at: '20:30:00', enrolled: 5, absences: 1, makeups: 1,
        }],
        error: null,
      }]);

      const result = await adapter.summaries({ from: '2026-12-07', to: '2026-12-13' });

      expect(statements[0]).toEqual({ rpc: 'class_summaries', args: { p_from: '2026-12-07', p_to: '2026-12-13' } });
      expect(result).toEqual({
        ok: true,
        data: [{
          courseId: 'c-1', date: '2026-12-07', startsAt: '19:00', endsAt: '20:30', enrolled: 5, absences: 1, makeups: 1, newDate: null, newStartsAt: null, newEndsAt: null,
        }],
      });
    });

    it('reads where a postponed class happens, keeping its original key', async () => {
      const { adapter } = adapterWith([{
        data: [{
          course_id: 'c-1', class_date: '2026-12-16', starts_at: '19:00:00', ends_at: '20:30:00', enrolled: 4, absences: 0, makeups: 0, new_date: '2026-12-19', new_starts_at: '13:00:00', new_ends_at: '14:30:00',
        }],
        error: null,
      }]);

      const { data } = await adapter.summaries({ from: '2026-12-14', to: '2026-12-20' });

      expect(data[0]).toMatchObject({
        date: '2026-12-16', startsAt: '19:00', endsAt: '20:30', newDate: '2026-12-19', newStartsAt: '13:00', newEndsAt: '14:30',
      });
    });

    it('fails FORBIDDEN for someone who is neither the admin nor a linked teacher', async () => {
      const { adapter } = adapterWith([withCode('42501')]);

      expect(await adapter.summaries({ from: '2026-12-07', to: '2026-12-13' }))
        .toEqual({ ok: false, code: RESULT_CODES.FORBIDDEN });
    });
  });

  describe('roster', () => {
    it('reads the enrolled and the make-ups of one class', async () => {
      const { adapter, statements } = adapterWith([{
        data: [
          {
            kind: 'enrolled', plan_id: 'l-1', person_id: 'p-1', display_name: 'Ana Quispe Mamani', plan_kind: 'full', plan_class_count: null, absent: false, missed_date: null, missed_starts_at: null,
          },
          {
            kind: 'makeup', plan_id: 'l-2', person_id: 'p-2', display_name: 'Rosa Huamán Torres', plan_kind: 'partial', plan_class_count: 4, absent: false, missed_date: '2026-12-07', missed_starts_at: '19:00:00',
          },
        ],
        error: null,
      }]);

      const result = await adapter.roster({ courseId: 'c-1', date: '2026-12-21', startsAt: '19:00' });

      expect(statements[0]).toEqual({
        rpc: 'class_roster', args: { p_course_id: 'c-1', p_class_date: '2026-12-21', p_starts_at: '19:00' },
      });
      expect(result.data).toEqual([
        {
          kind: 'enrolled', planId: 'l-1', personId: 'p-1', name: 'Ana Quispe Mamani', planKind: 'full', planClassCount: null, absent: false, postponementMiss: false, missed: null,
        },
        {
          kind: 'makeup', planId: 'l-2', personId: 'p-2', name: 'Rosa Huamán Torres', planKind: 'partial', planClassCount: 4, absent: false, postponementMiss: false, missed: { date: '2026-12-07', startsAt: '19:00' },
        },
      ]);
    });

    it('keeps a teacher\'s rows without ids, name or plan details as null', async () => {
      const { adapter } = adapterWith([{
        data: [{
          kind: 'enrolled', plan_id: null, person_id: null, display_name: null, plan_kind: null, plan_class_count: null, absent: true, missed_date: null, missed_starts_at: null,
        }],
        error: null,
      }]);

      const { data } = await adapter.roster({ courseId: 'c-1', date: '2026-12-07', startsAt: '19:00' });

      expect(data[0]).toEqual({
        kind: 'enrolled', planId: null, personId: null, name: null, planKind: null, planClassCount: null, absent: true, postponementMiss: false, missed: null,
      });
    });
  });

  describe('writes', () => {
    it('marks and clears an absence of one class of a plan', async () => {
      const { adapter, statements } = adapterWith([]);

      expect(await adapter.markAbsence({ planId: 'l-1', date: '2026-12-07', startsAt: '19:00' }))
        .toEqual({ ok: true, data: null });
      expect(await adapter.clearAbsence({ planId: 'l-1', date: '2026-12-07', startsAt: '19:00' }))
        .toEqual({ ok: true, data: null });

      const args = { p_plan_id: 'l-1', p_class_date: '2026-12-07', p_starts_at: '19:00' };
      expect(statements).toEqual([
        { rpc: 'admin_mark_absence', args },
        { rpc: 'admin_clear_absence', args },
      ]);
    });

    it('marks and clears "Por la postergación" with the same arguments as an absence', async () => {
      const { adapter, statements } = adapterWith([]);
      const request = { planId: 'l-1', date: '2026-12-16', startsAt: '19:00' };

      expect(await adapter.markPostponementMiss(request)).toEqual({ ok: true, data: null });
      expect(await adapter.clearPostponementMiss(request)).toEqual({ ok: true, data: null });

      const args = { p_plan_id: 'l-1', p_class_date: '2026-12-16', p_starts_at: '19:00' };
      expect(statements).toEqual([
        { rpc: 'admin_mark_postponement_miss', args },
        { rpc: 'admin_clear_postponement_miss', args },
      ]);
    });

    it('maps the refusals of the mark: not ended or not postponed INVALID, with an agreement IN_USE', async () => {
      const { adapter } = adapterWith([withCode('23514'), withCode('22023'), withCode('23503'), withCode('42501')]);
      const request = { planId: 'l-1', date: '2026-12-16', startsAt: '19:00' };

      expect((await adapter.markPostponementMiss(request)).code).toBe(RESULT_CODES.INVALID);
      expect((await adapter.markPostponementMiss(request)).code).toBe(RESULT_CODES.INVALID);
      expect((await adapter.clearPostponementMiss(request)).code).toBe(RESULT_CODES.IN_USE);
      expect((await adapter.markPostponementMiss(request)).code).toBe(RESULT_CODES.FORBIDDEN);
    });

    it('reads where one class was moved, filtered on its original key, or null', async () => {
      const { adapter, statements } = adapterWith([
        {
          data: [{
            id: 'q-1', new_date: '2026-12-19', new_starts_at: '13:00:00', new_ends_at: '14:30:00',
          }],
          error: null,
        },
        { data: [], error: null },
      ]);
      const key = { courseId: 'c-1', date: '2026-12-16', startsAt: '19:00' };

      expect(await adapter.postponementOf(key)).toEqual({
        ok: true,
        data: {
          id: 'q-1', newDate: '2026-12-19', newStartsAt: '13:00', newEndsAt: '14:30',
        },
      });
      expect(await adapter.postponementOf(key)).toEqual({ ok: true, data: null });
      expect(statements[0].table).toBe('class_postponements');
      expect(statements[0].calls).toEqual(expect.arrayContaining([
        ['eq', 'course_id', 'c-1'], ['eq', 'date', '2026-12-16'], ['eq', 'starts_at', '19:00'],
      ]));
    });

    it('refuses to clear an absence that has a make-up with IN_USE', async () => {
      const { adapter } = adapterWith([withCode('23503', 'the absence has a make-up')]);

      const result = await adapter.clearAbsence({ planId: 'l-1', date: '2026-12-07', startsAt: '19:00' });

      expect(result).toEqual({ ok: false, code: RESULT_CODES.IN_USE });
    });

    it('records a make-up and returns its id', async () => {
      const { adapter, statements } = adapterWith([{ data: 'u-1', error: null }]);

      const result = await adapter.recordMakeup({
        planId: 'l-2',
        missed: { date: '2026-12-07', startsAt: '19:00' },
        makeup: { date: '2026-12-21', startsAt: '19:00' },
      });

      expect(statements[0]).toEqual({
        rpc: 'admin_record_makeup',
        args: {
          p_plan_id: 'l-2',
          p_missed_date: '2026-12-07',
          p_missed_starts_at: '19:00',
          p_makeup_date: '2026-12-21',
          p_makeup_starts_at: '19:00',
        },
      });
      expect(result).toEqual({ ok: true, data: { id: 'u-1' } });
    });

    it('removes a make-up by its id (owner, 2026-12-02: "Botón Quitar")', async () => {
      const { adapter, statements } = adapterWith([]);

      expect(await adapter.removeMakeup('u-1')).toEqual({ ok: true, data: null });
      expect(statements[0]).toEqual({ rpc: 'admin_remove_makeup', args: { p_makeup_id: 'u-1' } });
    });

    it('maps a refused make-up (limit reached, not a class to offer) to INVALID', async () => {
      const { adapter } = adapterWith([withCode('23514'), withCode('22023')]);
      const request = {
        planId: 'l-2', missed: { date: '2026-12-07', startsAt: '19:00' }, makeup: { date: '2026-12-21', startsAt: '19:00' },
      };

      expect((await adapter.recordMakeup(request)).code).toBe(RESULT_CODES.INVALID);
      expect((await adapter.recordMakeup(request)).code).toBe(RESULT_CODES.INVALID);
    });
  });

  describe('forPlans', () => {
    it('reads the absences and make-ups of the given plans, with times as HH:MM', async () => {
      const { adapter, statements } = adapterWith([
        { data: [{ plan_id: 'l-2', class_date: '2026-12-07', starts_at: '19:00:00' }], error: null },
        {
          data: [{
            id: 'u-1', plan_id: 'l-2', missed_date: '2026-12-07', missed_starts_at: '19:00:00', makeup_date: '2026-12-21', makeup_starts_at: '19:00:00',
          }],
          error: null,
        },
        {
          data: [
            {
              id: 'g-1', plan_id: 'l-2', cancellation_id: 'k-1', kind: 'refund', amount: '45.00', method: 'cash', refunded_on: '2026-12-20',
            },
            {
              id: 'g-2', plan_id: 'l-2', cancellation_id: 'k-2', kind: 'makeup', amount: null, method: null, refunded_on: null,
            },
          ],
          error: null,
        },
        { data: [{ plan_id: 'l-2', postponement_id: 'q-1' }], error: null },
      ]);

      const result = await adapter.forPlans(['l-2']);

      expect(statements.map((s) => s.table)).toEqual(['class_absences', 'makeups', 'cancellation_agreements', 'postponement_misses']);
      statements.forEach((s) => expect(s.calls).toContainEqual(['in', 'plan_id', ['l-2']]));
      expect(result).toEqual({
        ok: true,
        data: {
          absences: [{ planId: 'l-2', classDate: '2026-12-07', startsAt: '19:00' }],
          makeups: [{
            id: 'u-1', planId: 'l-2', missedDate: '2026-12-07', missedStartsAt: '19:00', makeupDate: '2026-12-21', makeupStartsAt: '19:00',
          }],
          agreements: [
            {
              id: 'g-1', planId: 'l-2', cancellationId: 'k-1', postponementId: null, kind: 'refund', amount: 45, method: 'cash', refundedOn: '2026-12-20',
            },
            {
              id: 'g-2', planId: 'l-2', cancellationId: 'k-2', postponementId: null, kind: 'makeup', amount: null, method: null, refundedOn: null,
            },
          ],
          misses: [{ planId: 'l-2', postponementId: 'q-1' }],
        },
      });
      expect(statements[2].calls).toContainEqual(['select', 'id, plan_id, cancellation_id, postponement_id, kind, amount, method, refunded_on']);
      expect(statements[3].calls).toContainEqual(['in', 'plan_id', ['l-2']]);
    });

    it('answers no agreements when the plans have none', async () => {
      const none = { data: [], error: null };
      const { adapter } = adapterWith([none, none, none, none]);

      expect(await adapter.forPlans(['l-2'])).toEqual({
        ok: true,
        data: {
          absences: [], makeups: [], agreements: [], misses: [],
        },
      });
    });

    it('asks nothing when there are no plans', async () => {
      const { adapter, statements } = adapterWith([]);

      expect(await adapter.forPlans([])).toEqual({
        ok: true,
        data: {
          absences: [], makeups: [], agreements: [], misses: [],
        },
      });
      expect(statements).toEqual([]);
    });
  });

  describe('myTeacher', () => {
    it('reads the teacher linked to the signed-in account, filtered on that account', async () => {
      const { adapter, statements } = adapterWith([{ data: [{ teacher_id: 't-1' }], error: null }]);

      expect(await adapter.myTeacher('u-9')).toEqual({ ok: true, data: { teacherId: 't-1' } });
      // An admin reads every link: without the filter an admin would look like a teacher.
      expect(statements[0].table).toBe('teacher_accounts');
      expect(statements[0].calls).toContainEqual(['eq', 'profile_id', 'u-9']);
    });

    it('answers null for an account that is not a teacher', async () => {
      const { adapter } = adapterWith([{ data: [], error: null }]);

      expect(await adapter.myTeacher('u-9')).toEqual({ ok: true, data: null });
    });
  });
});
