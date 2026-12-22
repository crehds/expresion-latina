/** The room's next seven days: what takes it and the hours left to rent. */
import PropTypes from 'prop-types';

import DataTable from '../../../components/DataTable/DataTable';
import { useBlock } from '../composition/usePanel';
import { salonWeek } from '../domain/panel';
import PanelBlock from './PanelBlock';
import * as copy from './panelCopy';

const chips = (day) => (
  <span className="panel-gaps">
    {day.gaps.map((gap) => <span key={gap.startsAt}>{`${gap.startsAt}–${gap.endsAt}`}</span>)}
  </span>
);

export default function SalonBlock({ services, today, wide }) {
  const { loadCatalog, rentalsAdmin } = services;
  const block = useBlock(
    `salon|${today}`,
    () => [
      loadCatalog(), rentalsAdmin.listRentals(), rentalsAdmin.listRecurringRentals(),
      rentalsAdmin.listRecurringCancellations(),
    ],
    (rows, rentals, recurringRentals, cancellations) => salonWeek({
      rows, rentals, recurringRentals, cancellations, today,
    }),
  );
  const note = (day) => [
    day.date === today && copy.TODAY, day.holiday && copy.holidayNote(day.holiday),
  ].filter(Boolean).join(' · ');
  const title = (day) => (
    <span className="panel-day">
      <strong>{copy.dayTitle(day.date)}</strong>
      {note(day) && <span className="panel__muted">{note(day)}</span>}
    </span>
  );
  const columns = [
    { key: 'day', header: copy.DAY_HEADER, render: title },
    {
      key: 'taken',
      header: copy.TAKEN_HEADER,
      render: (day) => (
        <span className="panel-day">
          <span>{copy.classesText(day.classes)}</span>
          <span className="panel__muted">{copy.rentalsText(day.rentals)}</span>
        </span>
      ),
    },
    { key: 'free', header: copy.FREE_HEADER, render: chips },
    {
      key: 'hours',
      header: copy.HOURS_HEADER,
      align: 'end',
      render: (day) => <strong className="panel__nowrap">{copy.freeHours(day.freeMinutes)}</strong>,
    },
  ];

  return (
    <PanelBlock
      title={copy.SALON}
      level={2}
      lead={copy.SALON_LEAD}
      link={{ to: '/admin/rentals', label: copy.OPEN_CALENDAR }}
      block={block}
      what="las horas libres del salón"
    >
      {(week) => {
        if (!week.length) return <p className="panel-block__body">{copy.NO_ROOM}</p>;
        if (wide) {
          return (
            <div className="panel-table panel-table--today">
              <DataTable
                caption={copy.SALON_CAPTION}
                columns={columns}
                rows={week}
                rowKey={(day) => day.date}
                emptyMessage={copy.NO_ROOM}
              />
            </div>
          );
        }
        return (
          <ul className="panel-list" aria-label={copy.SALON_CAPTION}>
            {week.map((day) => (
              <li key={day.date} className="panel-list__day">
                <span className="panel-list__day-head">
                  {title(day)}
                  <strong>{copy.freeHours(day.freeMinutes)}</strong>
                </span>
                {chips(day)}
                <span className="panel__muted">{`${copy.classesText(day.classes)} · ${copy.rentalsText(day.rentals).toLowerCase()}`}</span>
              </li>
            ))}
          </ul>
        );
      }}
    </PanelBlock>
  );
}

SalonBlock.propTypes = {
  services: PropTypes.shape({
    loadCatalog: PropTypes.func,
    rentalsAdmin: PropTypes.shape({
      listRentals: PropTypes.func,
      listRecurringRentals: PropTypes.func,
      listRecurringCancellations: PropTypes.func,
    }),
  }).isRequired,
  today: PropTypes.string.isRequired,
  wide: PropTypes.bool.isRequired,
};
