/**
 * Tarifas, a rentals page (odd/tasks/admin-shell-rentals-ux S4, S8): the room's hourly
 * rates, the hours they cover, and how the coming rentals are worked out with them.
 */
import PropTypes from 'prop-types';

import { AdminPage, DataTable } from '../../../components';
import { days } from '../../../data';
import { formatDateOnly } from '../../../shared/dateOnly';
import { OPENING, toMinutes } from '../domain/openingHours';
import { defaultRentCents, toCents } from '../domain/rent';
import PageState from './PageState';
import RatesCard from './RatesCard';
import { useRentalsWorkspace } from './RentalsWorkspace';
import * as copy from './rentalsAdminCopy';
import * as ratesCopy from './rentalsRatesCopy';

import './css/rentals-rates.css';

const OPEN = toMinutes(OPENING.startsAt);
const SPAN = toMinutes(OPENING.endsAt) - OPEN;
const percent = (time) => Number(
  (((toMinutes(time) - OPEN) / SPAN) * 100).toFixed(1),
);
const TICKS = ['08:00', '12:00', '16:00', '20:00', '22:30'];
// shortcut: the next six only, so the table stays short; show more when the owner asks.
const CALC_LIMIT = 6;

const coveredMinutes = (rates) => rates.reduce((sum, rate) => sum + Math.max(
  0,
  Math.min(toMinutes(rate.endsAt), OPEN + SPAN) - Math.max(toMinutes(rate.startsAt), OPEN),
), 0);

function Coverage({ rates, rooms }) {
  const byRoom = rooms.map((room) => ({
    room, own: rates.filter((rate) => rate.roomId === room.id),
  }));
  const complete = byRoom.every(({ own }) => coveredMinutes(own) === SPAN);
  return (
    <section className="rates-coverage" aria-labelledby="rates-coverage-title">
      <h3 className="rates-coverage__title text-md" id="rates-coverage-title">{ratesCopy.COVERED_TITLE}</h3>
      {byRoom.map(({ room, own }) => (
        <div key={room.id}>
          {rooms.length > 1 && <p className="rates-coverage__room">{room.name}</p>}
          <ul className="rates-coverage__track">
            {own.map((rate) => (
              <li
                className="rates-coverage__segment"
                key={rate.id}
                style={{
                  left: `${percent(rate.startsAt)}%`,
                  width: `${percent(rate.endsAt) - percent(rate.startsAt)}%`,
                }}
              >
                {ratesCopy.segmentLabel(
                  rate.startsAt,
                  rate.endsAt,
                  copy.formatPrice(rate.hourlyPrice),
                )}
              </li>
            ))}
          </ul>
        </div>
      ))}
      <div className="rates-coverage__ticks" aria-hidden="true">
        {TICKS.map((tick) => <span key={tick} style={{ left: `${percent(tick)}%` }}>{tick}</span>)}
      </div>
      <p className="rates-coverage__note">{complete ? ratesCopy.ALL_COVERED : ratesCopy.SOME_UNCOVERED}</p>
    </section>
  );
}

/** Hours, the one rate that prices them (when there is exactly one) and the rent, by the domain. */
function priced(block, allRates) {
  const rates = allRates.filter((rate) => rate.roomId === block.roomId);
  const cents = defaultRentCents(block, rates);
  const touching = rates.filter((rate) => Math.min(toMinutes(block.endsAt), toMinutes(rate.endsAt))
    > Math.max(toMinutes(block.startsAt), toMinutes(rate.startsAt)));
  const hours = Number(((toMinutes(block.endsAt) - toMinutes(block.startsAt)) / 60).toFixed(2));
  return {
    cents,
    hoursText: ratesCopy.hoursTimes(
      hours,
      cents !== null && touching.length === 1 ? copy.formatPrice(touching[0].hourlyPrice) : null,
    ),
  };
}

const sinceMoney = (cents) => (cents === null ? copy.NO_PRICE : copy.formatPrice(cents / 100));

function calcRows({
  rentals, recurringRentals, rates, today,
}) {
  const single = rentals
    .filter((rental) => !rental.cancelledAt && rental.date >= today)
    .sort((a, b) => `${a.date}${a.startsAt}`.localeCompare(`${b.date}${b.startsAt}`))
    .slice(0, CALC_LIMIT)
    .map((rental) => {
      const { cents, hoursText } = priced(rental, rates);
      // The rent is the rental's own, as the list and the detail say it; the rate only explains it.
      const own = rental.rent === null || rental.rent === undefined ? null : toCents(rental.rent);
      return {
        id: rental.id,
        name: rental.renterName,
        detail: `${formatDateOnly(rental.date)}, ${copy.timeRange(rental.startsAt, rental.endsAt)}`,
        hours: own === null || own === cents ? hoursText : ratesCopy.NO_RATE_USED,
        rent: sinceMoney(own),
      };
    });
  const repeating = recurringRentals
    .filter((item) => !item.cancelledFrom && (!item.endsOn || item.endsOn >= today))
    .map((item) => {
      const dayNames = days.filter((day) => item.weekdays.includes(day.weekday)).map((day) => day.name).join(', ');
      const detail = `${dayNames}, ${copy.timeRange(item.startsAt, item.endsAt)}`;
      if (item.monthlyRent !== null && item.monthlyRent !== undefined) {
        return {
          id: item.id,
          name: item.renterName,
          detail,
          hours: ratesCopy.NO_RATE_USED,
          rent: ratesCopy.perMonth(copy.formatPrice(item.monthlyRent)),
        };
      }
      const { cents, hoursText } = priced(item, rates);
      return {
        id: item.id,
        name: item.renterName,
        detail,
        hours: hoursText,
        rent: cents === null ? copy.NO_PRICE : ratesCopy.perDate(sinceMoney(cents)),
      };
    });
  return [...single, ...repeating];
}

const rateShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  roomId: PropTypes.string.isRequired,
  startsAt: PropTypes.string.isRequired,
  endsAt: PropTypes.string.isRequired,
  hourlyPrice: PropTypes.number.isRequired,
});
Coverage.propTypes = {
  rates: PropTypes.arrayOf(rateShape).isRequired,
  rooms: PropTypes.arrayOf(PropTypes.shape({
    id: PropTypes.string.isRequired, name: PropTypes.string.isRequired,
  })).isRequired,
};

function Calculation({ rows }) {
  const columns = [
    {
      key: 'name',
      header: ratesCopy.CALC_RENTAL_HEADER,
      render: (row) => (
        <span className="rates-calc__who">
          <span>{row.name}</span>
          <span className="rates-calc__detail">{row.detail}</span>
        </span>
      ),
    },
    { key: 'hours', header: ratesCopy.CALC_HOURS_HEADER, align: 'end' },
    { key: 'rent', header: ratesCopy.CALC_RENT_HEADER, align: 'end' },
  ];
  return (
    <section className="rates-calc" aria-labelledby="rates-calc-title">
      <h3 className="rates-coverage__title text-md" id="rates-calc-title">{ratesCopy.CALC_TITLE}</h3>
      <DataTable
        stacked
        caption={ratesCopy.CALC_TITLE}
        columns={columns}
        rows={rows}
        rowKey={(row) => row.id}
        emptyMessage={ratesCopy.NO_CALC}
      />
    </section>
  );
}

Calculation.propTypes = {
  rows: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
};

export default function RentalsRates() {
  const {
    data, today, loadFailed, retry, writeThenLoad, admin,
  } = useRentalsWorkspace();

  if (!data) {
    return (
      <AdminPage title={copy.RATES_PAGE_TITLE}>
        {loadFailed
          ? <PageState kind="error" message={copy.RENTALS_LOAD_ERROR} onRetry={retry} />
          : <PageState kind="loading" message={copy.LOADING} />}
      </AdminPage>
    );
  }

  return (
    <RatesCard
      rates={data.rates}
      rooms={data.rows.rooms}
      coverage={<Coverage rates={data.rates} rooms={data.rows.rooms} />}
      onSave={(rate, fields) => writeThenLoad(() => (
        rate ? admin.updateRate(rate.id, fields) : admin.createRate(fields)
      ))}
      onRemove={(rate) => writeThenLoad(() => admin.removeRate(rate.id))}
    >
      <Calculation rows={calcRows({
        rentals: data.rentals, recurringRentals: data.recurringRentals, rates: data.rates, today,
      })}
      />
    </RatesCard>
  );
}
