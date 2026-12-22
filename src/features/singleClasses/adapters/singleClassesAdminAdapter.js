/**
 * The administrator's door to the academy's single classes (business-model-d5 S6, S7, S10, S12):
 * one method per admin function of the database. The database is the authority: it refuses anyone
 * who is not an admin (FORBIDDEN). Every method resolves to a result and never throws; a failure
 * carries a code and nothing of the error.
 *
 * Codes: 42501 FORBIDDEN; P0002 NOT_FOUND; 22023 INVALID (a bad value); 23514 INVALID (an ended
 * or cancelled class, places below the sign-ups taken, an absence that cannot be marked); 23503
 * IN_USE (a class with absences or agreements); 23P01 OVERLAP (the room is taken at that time).
 */
import { createRequestRunner } from '../../../shared/backend/requestRunner';

const cut = (time) => time.slice(0, 5);

const toClass = (r) => ({
  id: r.id,
  name: r.name,
  genreId: r.genre_id,
  genreName: r.genre_name,
  teacherId: r.teacher_id,
  teacherName: r.teacher_name,
  day: r.day,
  startsAt: cut(r.starts_at),
  endsAt: cut(r.ends_at),
  price: Number(r.price),
  places: r.places,
  taken: r.taken,
  confirmed: r.confirmed,
  pending: r.pending,
  attended: r.attended,
  cancelledAt: r.cancelled_at,
  /** `{ party, label, detail }`, as `reasonLine` reads it. */
  cancelReason: r.cancel_reason,
  /** Each date and hours the class left, oldest first, with its reason. */
  postponements: r.postponements.map((p) => ({
    day: p.day, startsAt: cut(p.starts_at), endsAt: cut(p.ends_at), reason: p.reason,
  })),
  /** People who paid for a cancelled class and have no agreement yet. */
  owed: r.owed,
});

const toSignup = (r) => ({
  subscriptionId: r.subscription_id,
  personId: r.person_id,
  fullName: r.full_name,
  hasAccount: r.has_account,
  contact: r.contact,
  kind: r.kind,
  status: r.status,
  possibleDuplicate: r.possible_duplicate,
  absent: r.absent,
  amount: Number(r.amount),
  paid: Number(r.paid),
  createdAt: r.created_at,
});

const done = () => null;

export function createSingleClassesAdminAdapter(getClient) {
  const run = createRequestRunner(getClient);

  return {
    /** The classes of `view` ('upcoming' | 'past') with the sign-ups they hold. */
    list: (view) => run(
      (client) => client.rpc('admin_list_single_classes', { p_view: view }),
      (rows) => (rows ?? []).map(toClass),
    ),

    /** One class; NOT_FOUND when nobody has that id. */
    get: (id) => run(
      (client) => client.rpc('admin_get_single_class', { p_id: id }),
      (rows) => toClass(rows[0]),
    ),

    /**
     * Creates (no `id`) or edits a class; returns `{ id }`. OVERLAP when the room is taken then,
     * INVALID for a bad value, an ended class or places below the sign-ups taken.
     */
    save: ({
      id, name, genreId, teacherId, day, startsAt, endsAt, price, places,
    }) => run(
      (client) => client.rpc('admin_save_single_class', {
        p_id: id ?? null,
        p_name: name,
        p_genre_id: genreId,
        p_teacher_id: teacherId,
        p_day: day,
        p_starts_at: startsAt,
        p_ends_at: endsAt,
        p_price: price,
        p_places: places,
      }),
      (answer) => ({ id: answer }),
    ),

    /** Cancels a class with its reason; IN_USE when it has absences marked. */
    cancel: (id, { reasonId, detail }) => run(
      (client) => client.rpc('admin_cancel_single_class', { p_id: id, p_reason_id: reasonId, p_detail: detail }),
      done,
    ),

    /** Brings a cancelled class back; IN_USE with agreements, OVERLAP when the room is taken. */
    restore: (id) => run((client) => client.rpc('admin_restore_single_class', { p_id: id }), done),

    /**
     * Moves a class and its sign-ups to another date and hours, with its reason. INVALID for a
     * date that passed, the same one or hours outside opening hours; OVERLAP; IN_USE as `cancel`.
     */
    postpone: (id, {
      day, startsAt, endsAt, reasonId, detail,
    }) => run(
      (client) => client.rpc('admin_postpone_single_class', {
        p_id: id,
        p_day: day,
        p_starts_at: startsAt,
        p_ends_at: endsAt,
        p_reason_id: reasonId,
        p_detail: detail,
      }),
      done,
    ),

    /** What occupies the room in those hours: `{ kind, label, startsAt, endsAt }`. */
    clashes: ({
      day, startsAt, endsAt, excludeId,
    }) => run(
      (client) => client.rpc('admin_single_class_clashes', {
        p_day: day, p_starts_at: startsAt, p_ends_at: endsAt, p_exclude: excludeId ?? null,
      }),
      (rows) => (rows ?? []).map((r) => ({
        kind: r.kind, label: r.label, startsAt: cut(r.starts_at), endsAt: cut(r.ends_at),
      })),
    ),

    /** The sign-ups of a class, oldest first; a pending one past the end is 'expired'. */
    signups: (classId) => run(
      (client) => client.rpc('admin_single_class_signups', { p_class_id: classId }),
      (rows) => (rows ?? []).map(toSignup),
    ),

    /** Marks that a confirmed sign-up did not come (the class must have started). Idempotent. */
    markAbsence: (subscriptionId) => run(
      (client) => client.rpc('admin_mark_single_class_absence', { p_subscription_id: subscriptionId }),
      done,
    ),

    clearAbsence: (subscriptionId) => run(
      (client) => client.rpc('admin_clear_single_class_absence', { p_subscription_id: subscriptionId }),
      done,
    ),
  };
}

export default createSingleClassesAdminAdapter;
