/**
 * The administrator's door to payments to teachers (odd/tasks/teacher-payments
 * S3, S7): the classes each one taught, read with `admin_taught_classes`, and
 * the `teacher_payments` table. Only an admin may do either. Every method
 * resolves to a result and never throws; money goes in and out as numbers, a
 * month as 'YYYY-MM' going in.
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';
import requireRows from '../../catalog/adapters/requireRows';

const hhmm = (time) => time.slice(0, 5);
const firstDay = (month) => `${month}-01`;
const done = () => null;

export function createTeacherPaymentsAdapter(getClient) {
  const run = createRequestRunner(getClient);

  return {
    listTaughtClasses: ({ from, to }) => run(
      (client) => client.rpc('admin_taught_classes', { p_from: from, p_to: to }),
      (rows) => (rows ?? []).map((r) => ({
        kind: r.kind,
        courseId: r.course_id,
        singleClassId: r.single_class_id,
        className: r.class_name,
        teacherId: r.teacher_id,
        titularId: r.titular_id,
        replacementReason: {
          party: r.replacement_reason_party,
          label: r.replacement_reason_label,
          detail: r.replacement_note,
        },
        date: r.class_date,
        startsAt: hhmm(r.starts_at),
        endsAt: hhmm(r.ends_at),
        originalDate: r.original_date,
      })),
    ),

    listPayments: (month) => run(
      (client) => client
        .from('teacher_payments')
        .select('id, teacher_id, month, amount, method, paid_on, note')
        .eq('month', firstDay(month))
        .order('paid_on')
        .order('created_at'),
      (rows) => (rows ?? []).map((r) => ({
        id: r.id,
        teacherId: r.teacher_id,
        month: r.month,
        amount: Number(r.amount),
        method: r.method,
        paidOn: r.paid_on,
        note: r.note,
      })),
    ),

    addPayment: ({
      teacherId, month, amount, method, paidOn, note,
    }) => run(
      (client) => client.from('teacher_payments').insert({
        teacher_id: teacherId, month: firstDay(month), amount, method, paid_on: paidOn, note,
      }),
      done,
    ),

    removePayment: (id) => run(
      async (client) => requireRows(await client.from('teacher_payments').delete().eq('id', id).select('id')),
      done,
    ),
  };
}

export default createTeacherPaymentsAdapter;
