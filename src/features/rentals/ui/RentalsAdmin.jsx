/**
 * The rentals of the room (S1, S3, S5, S6, A3-A5): the upcoming and past
 * rentals with their payment status, a panel to create or edit one (with the
 * clash check), a panel with the payments of a rental or of a month of a rented
 * course, the rented courses and the hourly rate. Everything is read again
 * after every write; the database stays the authority.
 */
import {
  useCallback, useContext, useEffect, useState,
} from 'react';

import {
  AdminPage, Button, DataTable, RowActions, SegmentedControl, SlideOver,
} from '../../../components';
import { formatDateOnly } from '../../../shared/dateOnly';
import BackendContext from '../../../shared/backend/BackendContext';
import { todayInLima } from '../../../shared/limaCalendar';
import useRentalsAdmin from '../composition/useRentalsAdmin';
import paymentStatus from '../domain/payments';
import { toCents } from '../domain/rent';
import RatesCard from './RatesCard';
import RentalForm from './RentalForm';
import RentedCourses from './RentedCourses';
import RentPayments, { money } from './RentPayments';
import RoomAgenda from './RoomAgenda';
import * as copy from './rentalsAdminCopy';

import './css/rentals-admin.css';

const WHEN = [{ value: 'upcoming', label: copy.UPCOMING }, { value: 'past', label: copy.PAST }];

const rentedCoursesOf = (rows) => {
  const genreNames = new Map(rows.genres.map((genre) => [genre.id, genre.name]));
  return rows.courses.filter((course) => course.is_rented).map((course) => ({
    id: course.id,
    name: copy.classNameOf(genreNames.get(course.genre_id) ?? course.genre_id, course.level),
    cycles: rows.courseCycles
      .filter((cycle) => cycle.course_id === course.id)
      .sort((a, b) => a.starts_on.localeCompare(b.starts_on))
      .map((cycle) => ({
        startsOn: cycle.starts_on,
        endsOn: cycle.ends_on,
        monthlyPrice: null,
        slots: rows.cycleSlots.filter((slot) => slot.cycle_id === cycle.id).map((slot) => ({
          weekday: slot.weekday,
          startsAt: slot.starts_at.slice(0, 5),
          endsAt: slot.ends_at.slice(0, 5),
        })),
      })),
  }));
};

export default function RentalsAdmin() {
  const admin = useRentalsAdmin();
  const { services } = useContext(BackendContext);
  const [data, setData] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [when, setWhen] = useState('upcoming');
  // Panels keep their target while they slide out. `target` is 'new' or an id.
  const [rentalPanel, setRentalPanel] = useState({ open: false, target: 'new', initial: undefined });
  const [payPanel, setPayPanel] = useState({ open: false, target: null });
  const [message, setMessage] = useState(null);

  const catalog = services?.catalog;
  const load = useCallback(async () => {
    setLoadFailed(false);
    const results = await Promise.all([
      catalog.loadCatalog(), admin.listRenters(), admin.listRates(),
      admin.listRentals(), admin.listRentPayments(), admin.listRentTerms(),
    ]);
    if (results.every((result) => result.ok)) {
      const [rows, renters, rates, rentals, payments, terms] = results.map((result) => result.data);
      setData({
        rows, renters, rates, rentals, payments, terms,
      });
    } else {
      setLoadFailed(true);
    }
  }, [catalog, admin]);

  useEffect(() => {
    if (catalog && admin) load();
  }, [catalog, admin, load]);

  if (!admin || !catalog) return null;
  if (loadFailed || !data) {
    return (
      <AdminPage title={copy.RENTALS_TITLE}>
        {loadFailed ? (
          <div>
            <p role="alert">{copy.RENTALS_LOAD_ERROR}</p>
            <Button onClick={load}>{copy.RETRY}</Button>
          </div>
        ) : <p>{copy.LOADING}</p>}
      </AdminPage>
    );
  }

  const {
    rows, renters, rates, rentals, payments, terms,
  } = data;
  const today = todayInLima(new Date());
  const roomId = rows.rooms[0]?.id;
  const writeThenLoad = async (call) => {
    const result = await call();
    if (result.ok) await load();
    return result;
  };

  const editing = rentals.find((rental) => rental.id === rentalPanel.target);
  const openRental = (target, initial) => {
    setMessage(null);
    setRentalPanel({ open: true, target, initial });
  };
  const closeRental = () => setRentalPanel((previous) => ({ ...previous, open: false }));
  const saveRental = async (fields) => {
    const result = await writeThenLoad(() => (
      editing ? admin.updateRental(editing.id, fields) : admin.createRental(fields)
    ));
    if (result.ok) closeRental();
    return result;
  };
  const removeRental = async (rental) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDeleteRental(formatDateOnly(rental.date)))) return;
    const result = await writeThenLoad(() => admin.removeRental(rental.id));
    setMessage(result.ok ? null : copy.errorMessage(result.code));
  };

  // What the payments panel shows: a rental, or a month of a rented course.
  const payTarget = payPanel.target;
  let pay = null;
  if (payTarget?.kind === 'rental') {
    const rental = rentals.find((candidate) => candidate.id === payTarget.id);
    if (rental) {
      pay = {
        name: rental.renterName ?? formatDateOnly(rental.date),
        rentCents: toCents(rental.rent),
        payments: payments.filter((payment) => payment.rentalId === rental.id),
        target: { rentalId: rental.id },
      };
    }
  } else if (payTarget?.kind === 'course') {
    pay = {
      name: payTarget.name,
      rentCents: payTarget.rentCents,
      payments: payments.filter(
        (payment) => payment.courseId === payTarget.courseId
          && payment.month?.slice(0, 7) === payTarget.month,
      ),
      target: { courseId: payTarget.courseId, month: `${payTarget.month}-01` },
    };
  }
  const closePay = () => setPayPanel((previous) => ({ ...previous, open: false }));

  const shown = rentals
    .filter((rental) => (when === 'upcoming' ? rental.date >= today : rental.date < today))
    .sort((a, b) => (when === 'upcoming' ? 1 : -1) * (a.date.localeCompare(b.date) || a.startsAt.localeCompare(b.startsAt)));

  const columns = [
    { key: 'date', header: copy.DATE_HEADER, render: (rental) => formatDateOnly(rental.date) },
    { key: 'hours', header: copy.HOURS_HEADER, render: (rental) => copy.timeRange(rental.startsAt, rental.endsAt) },
    { key: 'renterName', header: copy.RENTER_HEADER },
    {
      key: 'rent', header: copy.RENT_HEADER, align: 'end', render: (rental) => copy.formatPrice(rental.rent),
    },
    {
      key: 'status',
      header: copy.STATUS_HEADER,
      render: (rental) => {
        const { remainingCents, status } = paymentStatus({
          rentCents: toCents(rental.rent),
          payments: payments.filter((payment) => payment.rentalId === rental.id),
        });
        return status === 'paid' ? copy.PAID : copy.pendingStatus(money(remainingCents));
      },
    },
    {
      key: 'actions',
      header: copy.ACTIONS_HEADER,
      align: 'end',
      render: (rental) => {
        const name = rental.renterName ?? formatDateOnly(rental.date);
        return (
          <RowActions>
            <Button size="sm" aria-label={`${copy.PAYMENTS} ${name}`} onClick={() => setPayPanel({ open: true, target: { kind: 'rental', id: rental.id } })}>{copy.PAYMENTS}</Button>
            <Button size="sm" aria-label={`${copy.EDIT} ${name}`} onClick={() => openRental(rental.id)}>{copy.EDIT}</Button>
            <Button size="sm" variant="danger" aria-label={`${copy.DELETE} ${name}`} onClick={() => removeRental(rental)}>{copy.DELETE}</Button>
          </RowActions>
        );
      },
    },
  ];

  return (
    <AdminPage
      title={copy.RENTALS_TITLE}
      actions={<Button variant="primary" onClick={() => openRental('new')}>{copy.NEW_RENTAL}</Button>}
    >
      <RoomAgenda
        rows={rows}
        rentals={rentals}
        today={today}
        onRent={(gap) => openRental('new', gap)}
      />
      <SegmentedControl legend={copy.WHEN_LEGEND} options={WHEN} value={when} onChange={setWhen} />
      {message && <p className="text-md" role="alert">{message}</p>}
      <DataTable
        caption={copy.RENTALS_CAPTION}
        columns={columns}
        rows={shown}
        rowKey={(rental) => rental.id}
        emptyMessage={copy.NO_RENTALS}
      />
      <RentedCourses
        courses={rentedCoursesOf(rows)}
        holidays={rows.holidays}
        rates={rates}
        terms={terms}
        payments={payments}
        today={today}
        onPay={({
          courseId, month, name, rentCents,
        }) => setPayPanel({
          open: true,
          target: {
            kind: 'course', courseId, month, name, rentCents,
          },
        })}
      />
      <RatesCard
        rates={rates}
        onSave={(rate, fields) => writeThenLoad(() => (
          rate
            ? admin.updateRate(rate.id, { roomId: rate.roomId, ...fields })
            : admin.createRate({ roomId, ...fields })
        ))}
        onRemove={(rate) => writeThenLoad(() => admin.removeRate(rate.id))}
      />
      <SlideOver
        open={rentalPanel.open}
        title={editing ? `${copy.EDIT} ${editing.renterName ?? formatDateOnly(editing.date)}` : copy.NEW_RENTAL}
        onClose={closeRental}
      >
        <RentalForm
          // A new form for each rental, so no value of the previous one stays.
          key={`${rentalPanel.target}|${rentalPanel.initial?.date}|${rentalPanel.initial?.startsAt}|${rentalPanel.initial?.endsAt}`}
          rental={editing}
          initial={rentalPanel.initial}
          rows={rows}
          renters={renters}
          rates={rates}
          rentals={rentals}
          onSave={saveRental}
          onCancelClass={(cancel) => writeThenLoad(() => admin.cancelClassDate(cancel))}
          onCancel={closeRental}
        />
      </SlideOver>
      <SlideOver open={payPanel.open} title={copy.paymentsTitle(pay?.name ?? '')} onClose={closePay}>
        {pay && (
          <RentPayments
            rentCents={pay.rentCents}
            payments={pay.payments}
            today={today}
            onAdd={(fields) => writeThenLoad(
              () => admin.addRentPayment({ ...pay.target, ...fields }),
            )}
            onRemove={(id) => writeThenLoad(() => admin.removeRentPayment(id))}
          />
        )}
      </SlideOver>
    </AdminPage>
  );
}
