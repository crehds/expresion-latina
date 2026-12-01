/**
 * Calendario, the first rentals page (odd/tasks/admin-shell-rentals-ux S4): the
 * room's agenda, whose free time and "Nuevo alquiler" open the rental form.
 */
import { AdminPage, Button } from '../../../components';
import RoomAgenda from './RoomAgenda';
import { useRentalsWorkspace } from './RentalsWorkspace';
import * as copy from './rentalsAdminCopy';

export default function RentalsCalendar() {
  const {
    data, today, loadFailed, retry, openRental,
  } = useRentalsWorkspace();

  if (!data) {
    return (
      <AdminPage title={copy.CALENDAR_TITLE}>
        {loadFailed ? (
          <div>
            <p role="alert">{copy.RENTALS_LOAD_ERROR}</p>
            <Button onClick={retry}>{copy.RETRY}</Button>
          </div>
        ) : <p>{copy.LOADING}</p>}
      </AdminPage>
    );
  }

  return (
    <AdminPage
      title={copy.CALENDAR_TITLE}
      actions={<Button variant="primary" onClick={() => openRental('new')}>{copy.NEW_RENTAL}</Button>}
    >
      <RoomAgenda
        rows={data.rows}
        rentals={data.rentals}
        recurringRentals={data.recurringRentals}
        cancellations={data.cancellations}
        today={today}
        onRent={(gap) => openRental('new', gap)}
      />
    </AdminPage>
  );
}
