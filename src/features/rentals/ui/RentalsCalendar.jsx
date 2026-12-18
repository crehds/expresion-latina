/**
 * Calendario, the first rentals page (odd/tasks/admin-shell-rentals-ux S4, S6, S8):
 * from 900px up the room's week on the calendar component, below it one day at
 * a time as a list. Only one of the two is in the document.
 */
import { AdminPage, Button, PageState } from '../../../components';
import RoomAgenda from './RoomAgenda';
import RoomWeek from './RoomWeek';
import { useRentalsWorkspace } from './RentalsWorkspace';
import useWide from './useWide';
import * as copy from './rentalsAdminCopy';

import './css/rentals-calendar.css';

const LOADING_DAYS = [0, 1, 2, 3, 4, 5, 6];

export default function RentalsCalendar() {
  const {
    data, today, loadFailed, retry, openRental, openDetail,
  } = useRentalsWorkspace();
  const wide = useWide();

  if (!data) {
    return (
      <AdminPage title={copy.CALENDAR_TITLE}>
        {loadFailed ? (
          <PageState kind="error" message={copy.RENTALS_LOAD_ERROR} onRetry={retry} />
        ) : (
          <>
            <p className="page-state__status text-md" role="status">{copy.LOADING}</p>
            <div className="rentals-calendar__loading" aria-hidden="true">
              {LOADING_DAYS.map((day) => <span key={day} className="rentals-calendar__loading-day" />)}
            </div>
          </>
        )}
      </AdminPage>
    );
  }

  if (wide) {
    return (
      <RoomWeek
        rows={data.rows}
        rentals={data.rentals}
        recurringRentals={data.recurringRentals}
        cancellations={data.cancellations}
        today={today}
        onNewRental={() => openRental('new')}
        onRent={(gap) => openRental('new', gap)}
        onOpen={openDetail}
      />
    );
  }

  return (
    <AdminPage
      title={copy.CALENDAR_TITLE}
      actions={<Button variant="primary" data-creates onClick={() => openRental('new')}>{copy.NEW_RENTAL}</Button>}
    >
      <RoomAgenda
        rows={data.rows}
        rentals={data.rentals}
        recurringRentals={data.recurringRentals}
        cancellations={data.cancellations}
        today={today}
        onRent={(gap) => openRental('new', gap)}
        onOpen={openDetail}
      />
    </AdminPage>
  );
}
