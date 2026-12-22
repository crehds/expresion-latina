/**
 * The workspace of the rentals pages (odd/tasks/admin-shell-rentals-ux S4, S7):
 * the layout route of Calendario, Lista and Tarifas. It reads the room's data
 * once, keeps it while the administrator moves between those pages, renders the
 * page of the address in its `Outlet`, and owns the panels any page opens
 * (the rental form, the payments, the cancel form, a rental's detail, postpone,
 * agreement). Everything is read again
 * after every write; the database stays the authority.
 *
 * `useRentalsWorkspace()` gives a page:
 * - `data`: `{ rows, renters, rates, rentals, recurringRentals, cancellations, payments,
 *   postponements, agreements }`,
 *   or `null` while the first read runs and after a read fails. `rows` is the
 *   catalog (rooms, courses, cycles, slots...) with the courses service's class
 *   cancellations as `classCancellations`; the rest are the adapter's lists.
 * - `today`: today in Lima, 'YYYY-MM-DD'.
 * - `loadFailed`: true when the last read failed; `retry()` reads again.
 * - `writeThenLoad(call)`: runs `call()` (a write that resolves to `{ ok, code? }`),
 *   reads everything again when it succeeds, and resolves to its result.
 * - `act(call)`: `writeThenLoad` for a write with no panel of its own; a refusal
 *   sets `message` (a fixed sentence, `null` otherwise), which the workspace says itself:
 *   above the page, or inside the detail while the detail is open.
 *   Opening the rental form or the cancel form clears it.
 * - `admin`, `coursesAdmin`: the rentals and the courses admin adapters.
 * - `openRental(target, prefill?)`: the rental form. `target` is 'new', the id of
 *   a rental or the id of a repeating rental; `prefill` (new only) is
 *   `{ date, startsAt, endsAt }`.
 * - `openPayments(target)`: the payments of `{ kind: 'rental', id }`, or of a month
 *   of a repeating rental, `{ kind: 'recurring', recurringId, month: 'YYYY-MM' }`.
 * - `openCancel(target)`: the cancel form for `{ kind: 'rental', id }`,
 *   `{ kind: 'recurring', id }` (from a date, today by default) or `{ kind: 'date', id, date }`
 *   (one date of a repeating rental).
 * - `openPostpone(rentalId)` and `openAgreement({ kind: 'rental' | 'recurring', id })`: both
 *   replace the detail,
 *   which comes back when they close.
 * - `openDetail(target)`: the detail of `{ kind: 'rental', id }` or `{ kind: 'recurring', id }`.
 *   Opening any other panel closes it, and it closes by itself when its rental is gone.
 */
import {
  createContext, useCallback, useContext, useEffect, useMemo, useState,
} from 'react';
import { Outlet } from 'react-router-dom';

import { SlideOver } from '../../../components';
import BackendContext from '../../../shared/backend/BackendContext';
import { anniversary, todayInLima } from '../../../shared/limaCalendar';
import useCoursesAdmin from '../../catalog/composition/useCoursesAdmin';
import useRentalsAdmin from '../composition/useRentalsAdmin';
import { agreementsOf, refundedCents } from '../domain/agreements';
import paymentStatus from '../domain/payments';
import { toCents } from '../domain/rent';
import AgreementForm from './AgreementForm';
import CancelForm from './CancelForm';
import PostponeForm from './PostponeForm';
import * as changes from './rentalChangesCopy';
import { RecurringDetail, SingleDetail } from './RentalDetail';
import RentalForm from './RentalForm';
import RentPayments, { money } from './RentPayments';
import {
  dayNamesOf, monthRowsOf, nameOf, paymentsSubtitle, recurringName,
} from './recurringView';
import * as copy from './rentalsAdminCopy';

const RentalsWorkspaceContext = createContext(null);

export const useRentalsWorkspace = () => useContext(RentalsWorkspaceContext);

export { nameOf, recurringName };

// The catalog rows read class cancellations in their own shape; the admin reads them
// through the courses service.
const withClassCancellations = (rows, cancellations) => ({
  ...rows,
  classCancellations: cancellations.map((c) => ({
    course_id: c.courseId, date: c.date, starts_at: c.startsAt,
  })),
});

export default function RentalsWorkspace() {
  const admin = useRentalsAdmin();
  const coursesAdmin = useCoursesAdmin();
  const { services } = useContext(BackendContext);
  const [data, setData] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  // Panels keep their target while they slide out. `target` is 'new' or an id.
  const [rentalPanel, setRentalPanel] = useState({ open: false, target: 'new', initial: undefined });
  const [payPanel, setPayPanel] = useState({ open: false, target: null, opened: null });
  // What is being cancelled: a rental, a repeating rental (from a date) or one date of it.
  const [cancelPanel, setCancelPanel] = useState({ open: false, target: null });
  const [detailPanel, setDetailPanel] = useState({ open: false, target: null });
  const [postponePanel, setPostponePanel] = useState({ open: false, target: null });
  const [agreementPanel, setAgreementPanel] = useState({ open: false, target: null });
  const [message, setMessage] = useState(null);

  const catalog = services?.catalog;
  const load = useCallback(async () => {
    setLoadFailed(false);
    const results = await Promise.all([
      catalog.loadCatalog(), admin.listRenters(), admin.listRates(),
      admin.listRentals(), admin.listRecurringRentals(), admin.listRecurringCancellations(),
      admin.listRentPayments(), coursesAdmin.listCancellations(),
      admin.listRentalPostponements(), admin.listRentAgreements(),
    ]);
    if (results.every((result) => result.ok)) {
      const [
        rows,
        renters,
        rates,
        rentals,
        recurringRentals,
        cancellations,
        payments,
        classCancellations,
        postponements,
        agreements,
      ] = results.map((result) => result.data);
      setData({
        rows: withClassCancellations(rows, classCancellations),
        renters,
        rates,
        rentals,
        recurringRentals,
        cancellations,
        payments,
        postponements,
        agreements,
      });
    } else {
      setLoadFailed(true);
    }
  }, [catalog, admin, coursesAdmin]);

  useEffect(() => {
    if (catalog && admin && coursesAdmin) load();
  }, [catalog, admin, coursesAdmin, load]);

  const writeThenLoad = useCallback(async (call) => {
    const result = await call();
    if (result.ok) await load();
    return result;
  }, [load]);
  // A write without a panel of its own: its refusal is said on the page.
  const act = useCallback(async (call) => {
    const result = await writeThenLoad(call);
    setMessage(result.ok ? null : copy.errorMessage(result.code, copy.RENTAL_ERRORS));
  }, [writeThenLoad]);
  // One panel at a time: a panel opened from the detail replaces it.
  const closeDetail = useCallback(
    () => setDetailPanel((previous) => ({ ...previous, open: false })),
    [],
  );
  const openDetail = useCallback((target) => setDetailPanel({ open: true, target }), []);
  const openRental = useCallback((target, initial) => {
    setMessage(null);
    closeDetail();
    setRentalPanel({ open: true, target, initial });
  }, []);
  // `opened` is the month the panel opened on: choosing another month keeps it offered.
  const openPayments = useCallback((target) => {
    closeDetail();
    setPayPanel({ open: true, target, opened: target.month });
  }, [closeDetail]);
  const openCancel = useCallback((target) => {
    setMessage(null);
    closeDetail();
    setCancelPanel({ open: true, target });
  }, [closeDetail]);

  const openPostpone = useCallback((id) => {
    setMessage(null);
    closeDetail();
    setPostponePanel({ open: true, target: id });
  }, [closeDetail]);
  const openAgreement = useCallback((target) => {
    setMessage(null);
    closeDetail();
    setAgreementPanel({ open: true, target });
  }, [closeDetail]);

  const today = todayInLima(new Date());
  const shown = loadFailed ? null : data;
  const value = useMemo(() => ({
    data: shown,
    today,
    loadFailed,
    retry: load,
    writeThenLoad,
    act,
    message,
    admin,
    coursesAdmin,
    openRental,
    openPayments,
    openCancel,
    openDetail,
    openPostpone,
    openAgreement,
  }), [
    shown, today, loadFailed, load, writeThenLoad, act, message, admin, coursesAdmin,
    openRental, openPayments, openCancel, openDetail, openPostpone, openAgreement,
  ]);

  if (!admin || !catalog || !coursesAdmin) return null;
  // A refusal is said once on the page, above it; while the detail is open (a modal, the page
  // behind it inert) it is said inside the detail instead.
  const refusal = message && <p className="text-md" role="alert">{message}</p>;
  // The page is the same child in both returns, so it keeps its state when the data arrives.
  if (!shown) {
    return (
      <RentalsWorkspaceContext.Provider value={value}>
        {refusal}
        <Outlet />
      </RentalsWorkspaceContext.Provider>
    );
  }

  const {
    rows, renters, rates, rentals, recurringRentals, cancellations, payments, agreements,
  } = shown;

  const editingRental = rentals.find((rental) => rental.id === rentalPanel.target);
  const editingRecurring = recurringRentals.find((rental) => rental.id === rentalPanel.target);
  const closeRental = () => setRentalPanel((previous) => ({ ...previous, open: false }));
  const saveWith = (create, update) => async (fields) => {
    const result = await writeThenLoad(() => (
      editingRental ?? editingRecurring ? update(fields) : create(fields)
    ));
    if (result.ok) closeRental();
    return result;
  };
  const saveRental = saveWith(
    (fields) => admin.createRental(fields),
    (fields) => admin.updateRental(editingRental.id, fields),
  );
  const saveRecurring = saveWith(
    (fields) => admin.createRecurringRental(fields),
    (fields) => admin.updateRecurringRental(editingRecurring.id, fields),
  );

  const cancelTarget = cancelPanel.target;
  const closeCancel = () => setCancelPanel((previous) => ({ ...previous, open: false }));
  const confirmCancel = async ({ reason, from }) => {
    const call = {
      rental: () => admin.cancelRental(cancelTarget.id, reason),
      recurring: () => admin.cancelRecurringRental(cancelTarget.id, { from, reason }),
      date: () => admin.cancelRecurringDate({
        recurringRentalId: cancelTarget.id, date: cancelTarget.date, reason,
      }),
    }[cancelTarget.kind];
    const result = await writeThenLoad(call);
    if (result.ok) closeCancel();
    return result;
  };

  // What the payments panel shows: a rental, or a month of a repeating rental.
  const payTarget = payPanel.target;
  let pay = null;
  if (payTarget?.kind === 'rental') {
    const rental = rentals.find((candidate) => candidate.id === payTarget.id);
    if (rental) {
      pay = {
        name: nameOf(rental),
        subtitle: paymentsSubtitle({ rental, rates }),
        rentCents: toCents(rental.rent),
        payments: payments.filter((payment) => payment.rentalId === rental.id),
        refunds: agreementsOf(agreements, { rentalId: rental.id }).filter((a) => a.amount),
        target: { rentalId: rental.id },
      };
    }
  } else if (payTarget?.kind === 'recurring') {
    const recurring = recurringRentals.find((candidate) => candidate.id === payTarget.recurringId);
    const monthRows = recurring && monthRowsOf({
      recurring,
      own: cancellations.filter((c) => c.recurringRentalId === recurring.id),
      rates,
      payments,
      today,
    });
    const row = monthRows?.find((candidate) => candidate.month === payTarget.month);
    // This month, the next, and the one opened from the detail; the detail lists them all.
    const offered = [
      today.slice(0, 7), anniversary(`${today.slice(0, 7)}-01`, 1).slice(0, 7), payPanel.opened,
    ];
    if (row) {
      pay = {
        name: recurring.renterName ?? '',
        subtitle: paymentsSubtitle({ recurring, rates }),
        rentCents: row.rentCents,
        months: monthRows.filter((candidate) => offered.includes(candidate.month)).map(
          (candidate) => ({ value: candidate.month, label: copy.monthOption(candidate.month) }),
        ),
        month: row.month,
        dateCount: row.classCount,
        payments: payments.filter(
          (payment) => payment.recurringRentalId === recurring.id
            && payment.month?.slice(0, 7) === row.month,
        ),
        refunds: agreementsOf(agreements, {
          recurringRentalId: recurring.id, month: row.month,
        }).filter((a) => a.amount),
        target: { recurringRentalId: recurring.id, month: `${row.month}-01` },
      };
    }
  }
  const closePay = () => setPayPanel((previous) => ({ ...previous, open: false }));

  // What the detail panel shows; it closes when its rental no longer exists.
  const detailTarget = detailPanel.target;
  const detailed = detailTarget?.kind === 'recurring'
    ? recurringRentals.find((candidate) => candidate.id === detailTarget.id)
    : rentals.find((candidate) => candidate?.id === detailTarget?.id);

  const detailShown = detailPanel.open && Boolean(detailed);

  const postponed = rentals.find((candidate) => candidate.id === postponePanel.target);
  const closePostpone = () => {
    setPostponePanel((previous) => ({ ...previous, open: false }));
    openDetail({ kind: 'rental', id: postponePanel.target });
  };
  const savePostponement = async (slot) => {
    const result = await writeThenLoad(() => admin.postponeRental(postponed.id, slot));
    if (result.ok) closePostpone();
    return result;
  };

  // Who the agreement is with, what its form offers and what was paid.
  const agreementTarget = agreementPanel.target;
  let agreement = null;
  // Payments and agreements point to their rental in the same way, so one filter serves both.
  const paidOf = (target) => paymentStatus({
    rentCents: null, payments: agreementsOf(payments, target),
  }).paidCents;
  const refundableOf = (target) => paidOf(target) - refundedCents(agreementsOf(agreements, target));
  if (agreementTarget?.kind === 'rental') {
    const rental = rentals.find((candidate) => candidate.id === agreementTarget.id);
    if (rental) {
      agreement = {
        subtitle: changes.slotSubtitle(
          nameOf(rental),
          rental.date,
          rental.startsAt,
          rental.endsAt,
        ),
        target: { rentalId: rental.id },
        paidLine: () => changes.paidForRental(money(paidOf({ rentalId: rental.id }))),
        refundableCents: () => refundableOf({ rentalId: rental.id }),
      };
    }
  } else if (agreementTarget?.kind === 'recurring') {
    const recurring = recurringRentals.find((candidate) => candidate.id === agreementTarget.id);
    if (recurring) {
      const listed = monthRowsOf({
        recurring,
        own: cancellations.filter((c) => c.recurringRentalId === recurring.id),
        rates,
        payments,
        today,
      }).map((row) => row.month);
      // A rental with no month listed yet (it starts later) takes its first one.
      const months = listed.length ? listed : [recurring.startsOn.slice(0, 7)];
      agreement = {
        subtitle: changes.repeatingSubtitle(
          nameOf(recurring),
          dayNamesOf(recurring),
          recurring.startsAt,
          recurring.endsAt,
        ),
        target: { recurringRentalId: recurring.id },
        months: months.map((month) => ({ value: month, label: copy.monthLabel(month) })),
        initialMonth: months.includes(today.slice(0, 7)) ? today.slice(0, 7) : months.at(-1),
        paidLine: (month) => changes.paidInMonth(
          month,
          money(paidOf({ recurringRentalId: recurring.id, month })),
        ),
        refundableCents: (month) => refundableOf({ recurringRentalId: recurring.id, month }),
      };
    }
  }
  const closeAgreement = () => {
    setAgreementPanel((previous) => ({ ...previous, open: false }));
    openDetail(agreementTarget);
  };
  const saveAgreement = async (fields) => {
    const result = await writeThenLoad(
      () => admin.addRentAgreement({ ...agreement.target, ...fields }),
    );
    if (result.ok) closeAgreement();
    return result;
  };

  const editedName = editingRecurring
    ? recurringName(editingRecurring)
    : editingRental && nameOf(editingRental);

  return (
    <RentalsWorkspaceContext.Provider value={value}>
      {!detailShown && refusal}
      <Outlet />
      <SlideOver
        open={detailShown}
        title={detailed ? (detailed.renterName ?? nameOf(detailed)) : ''}
        onClose={closeDetail}
      >
        {detailShown && refusal}
        {detailed && (detailTarget.kind === 'recurring'
          ? <RecurringDetail recurring={detailed} workspace={value} />
          : <SingleDetail rental={detailed} workspace={value} />)}
      </SlideOver>
      <SlideOver
        open={rentalPanel.open}
        title={editedName ? `${copy.EDIT} ${editedName}` : copy.NEW_RENTAL}
        onClose={closeRental}
      >
        <RentalForm
          // A new form for each rental, so no value of the previous one stays.
          key={`${rentalPanel.target}|${rentalPanel.initial?.date}|${rentalPanel.initial?.startsAt}|${rentalPanel.initial?.endsAt}`}
          rental={editingRental}
          recurring={editingRecurring}
          initial={rentalPanel.initial}
          rows={rows}
          renters={renters}
          rates={rates}
          rentals={rentals}
          recurringRentals={recurringRentals}
          cancellations={cancellations}
          today={today}
          coursesAdmin={coursesAdmin}
          onSave={saveRental}
          onSaveRecurring={saveRecurring}
          onCancelClass={(cancel) => writeThenLoad(() => coursesAdmin.cancelClassDate(cancel))}
          onCancel={closeRental}
        />
      </SlideOver>
      <SlideOver
        open={payPanel.open}
        title={copy.paymentsTitle(pay?.name ?? '')}
        subtitle={pay?.subtitle}
        onClose={closePay}
      >
        {pay && (
          <RentPayments
            rentCents={pay.rentCents}
            payments={pay.payments}
            today={today}
            months={pay.months}
            month={pay.month}
            dateCount={pay.dateCount}
            refunds={pay.refunds}
            onMonth={(month) => setPayPanel((previous) => ({
              ...previous, target: { ...previous.target, month },
            }))}
            onClose={closePay}
            onAdd={(fields) => writeThenLoad(
              () => admin.addRentPayment({ ...pay.target, ...fields }),
            )}
            onRemove={(id) => writeThenLoad(() => admin.removeRentPayment(id))}
          />
        )}
      </SlideOver>
      <SlideOver
        open={cancelPanel.open}
        title={cancelTarget?.kind === 'date' ? copy.CANCEL_DATE : copy.CANCEL_RENTAL}
        onClose={closeCancel}
      >
        {cancelTarget && (
          <CancelForm
            key={`${cancelTarget.kind}|${cancelTarget.id}|${cancelTarget.date}`}
            from={cancelTarget.kind === 'recurring' ? today : undefined}
            onConfirm={confirmCancel}
            onClose={closeCancel}
          />
        )}
      </SlideOver>
      <SlideOver
        open={postponePanel.open && Boolean(postponed)}
        title={changes.POSTPONE_TITLE}
        subtitle={postponed && changes.slotSubtitle(
          nameOf(postponed),
          postponed.date,
          postponed.startsAt,
          postponed.endsAt,
        )}
        onClose={closePostpone}
      >
        {postponePanel.open && postponed && (
          <PostponeForm
            key={postponed.id}
            rental={postponed}
            rows={rows}
            rentals={rentals}
            recurringRentals={recurringRentals}
            cancellations={cancellations}
            today={today}
            onSave={savePostponement}
            onCancel={closePostpone}
          />
        )}
      </SlideOver>
      <SlideOver
        open={agreementPanel.open && Boolean(agreement)}
        title={changes.REGISTER}
        subtitle={agreement?.subtitle}
        onClose={closeAgreement}
      >
        {agreementPanel.open && agreement && (
          <AgreementForm
            key={agreementTarget.id}
            months={agreement.months}
            initialMonth={agreement.initialMonth}
            paidLine={agreement.paidLine}
            refundableCents={agreement.refundableCents}
            today={today}
            onSave={saveAgreement}
            onCancel={closeAgreement}
          />
        )}
      </SlideOver>
    </RentalsWorkspaceContext.Provider>
  );
}
