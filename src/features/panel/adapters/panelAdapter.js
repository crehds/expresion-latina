/**
 * The reads only the monitoring panel needs (odd/tasks/monitoring-panel S2): what waits for the
 * admin, one month of the academy's money and who missed 3 classes or more. Every method resolves
 * to a result and never throws.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import { toCents } from '../../rentals/domain/rent';

export default function createPanelAdapter(getClient) {
  const run = createRequestRunner(getClient);

  return {
    pending: () => run(
      (client) => client.rpc('admin_panel_pending'),
      ([row]) => ({
        enrollments: row.enrollments,
        oldestDay: row.oldest_day,
        duplicates: row.duplicates,
        duplicateName: row.duplicate_name,
      }),
    ),

    /** `month` is 'YYYY-MM'. */
    money: (month) => run(
      (client) => client.rpc('admin_panel_money', { p_month: `${month}-01` }),
      ([row]) => ({
        studentPayments: row.student_payments,
        studentCents: toCents(row.student_total),
        refunds: row.refunds,
        refundCents: toCents(row.refund_total),
        makeups: row.makeups,
        compensations: row.compensations,
        discounts: row.discounts,
        discountCents: toCents(row.discount_total),
      }),
    ),

    absences: ({ from, to }) => run(
      (client) => client.rpc('admin_panel_absences', { p_from: from, p_to: to }),
      (rows) => (rows ?? []).map((r) => ({
        personId: r.person_id,
        name: r.full_name,
        courseId: r.course_id,
        absences: r.absences,
        classes: r.classes,
      })),
    ),

    /** The plans marked "Por la postergación", by postponement id: `Map<string, string[]>`. */
    postponementMisses: () => run(
      (client) => client.from('postponement_misses').select('postponement_id, plan_id'),
      (rows) => (rows ?? []).reduce(
        (misses, r) => misses.set(
          r.postponement_id,
          [...(misses.get(r.postponement_id) ?? []), r.plan_id],
        ),
        new Map(),
      ),
    ),
  };
}
