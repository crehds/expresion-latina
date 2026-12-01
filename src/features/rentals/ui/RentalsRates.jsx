/** Tarifas, a rentals page (odd/tasks/admin-shell-rentals-ux S4): the room's hourly rates. */
import { AdminPage, Button } from '../../../components';
import RatesCard from './RatesCard';
import { useRentalsWorkspace } from './RentalsWorkspace';
import * as copy from './rentalsAdminCopy';

export default function RentalsRates() {
  const {
    data, loadFailed, retry, writeThenLoad, admin,
  } = useRentalsWorkspace();

  if (!data) {
    return (
      <AdminPage title={copy.RATES_PAGE_TITLE}>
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
    <AdminPage title={copy.RATES_PAGE_TITLE}>
      <RatesCard
        rates={data.rates}
        rooms={data.rows.rooms}
        onSave={(rate, fields) => writeThenLoad(() => (
          rate ? admin.updateRate(rate.id, fields) : admin.createRate(fields)
        ))}
        onRemove={(rate) => writeThenLoad(() => admin.removeRate(rate.id))}
      />
    </AdminPage>
  );
}
