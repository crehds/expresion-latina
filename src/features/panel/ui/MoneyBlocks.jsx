/** The month's money: the academy's and the rentals', apart. No profit is calculated. */
import PropTypes from 'prop-types';

import { useBlock } from '../composition/usePanel';
import { rentFigures, teacherTotal } from '../domain/panel';
import PanelBlock from './PanelBlock';
import * as copy from './panelCopy';

function Line({
  term, note = null, cents, warn = false,
}) {
  return (
    <div className="panel-money__line">
      <dt>
        {term}
        {note && <span className="panel__muted">{note}</span>}
      </dt>
      <dd className={warn ? 'panel-money__warn' : undefined}>{copy.money(cents)}</dd>
    </div>
  );
}

Line.propTypes = {
  term: PropTypes.string.isRequired,
  note: PropTypes.string,
  cents: PropTypes.number.isRequired,
  warn: PropTypes.bool,
};

export function AcademyBlock({ services, month }) {
  const { panelAdmin, teacherPaymentsAdmin } = services;
  const block = useBlock(
    `academy|${month}`,
    () => [panelAdmin.money(month), teacherPaymentsAdmin.listPayments(month)],
    (money, payments) => ({ ...money, teacher: teacherTotal(payments) }),
  );
  return (
    <PanelBlock
      title={copy.ACADEMY}
      link={{ to: '/admin/teacher-payments', label: copy.SEE_TEACHER_PAYMENTS }}
      block={block}
      what="el dinero de la academia"
    >
      {(data) => (
        <>
          <dl className="panel-money">
            <Line
              term={copy.COLLECTED_FROM_STUDENTS}
              note={data.studentPayments ? copy.paymentsCount(data.studentPayments) : null}
              cents={data.studentCents}
            />
            <Line
              term={copy.REFUNDED}
              note={data.refunds ? copy.refundsCount(data.refunds) : null}
              cents={data.refundCents}
            />
            <Line
              term={copy.PAID_TO_TEACHERS}
              note={data.teacher.teachers ? copy.teachersCount(data.teacher.teachers) : null}
              cents={data.teacher.cents}
            />
          </dl>
          {copy.agreedNote(data) && <p className="panel-block__note panel__muted">{copy.agreedNote(data)}</p>}
        </>
      )}
    </PanelBlock>
  );
}

AcademyBlock.propTypes = {
  services: PropTypes.shape({
    panelAdmin: PropTypes.shape({ money: PropTypes.func }),
    teacherPaymentsAdmin: PropTypes.shape({ listPayments: PropTypes.func }),
  }).isRequired,
  month: PropTypes.string.isRequired,
};

export function RentalsBlock({ services, month, today }) {
  const { rentalsAdmin } = services;
  const block = useBlock(
    `rent|${month}`,
    () => [
      rentalsAdmin.listRentals(), rentalsAdmin.listRecurringRentals(),
      rentalsAdmin.listRecurringCancellations(), rentalsAdmin.listRentPayments(),
      rentalsAdmin.listRates(), rentalsAdmin.listRentAgreements(),
    ],
    (rentals, recurringRentals, cancellations, payments, rates, agreements) => rentFigures({
      data: {
        rentals, recurringRentals, cancellations, payments, rates, agreements,
      },
      month,
      today,
    }),
  );
  return (
    <PanelBlock
      title={copy.RENTALS}
      link={{ to: '/admin/rentals/list', label: copy.SEE_RENTALS }}
      block={block}
      what="los alquileres"
    >
      {(data) => (
        <dl className="panel-money">
          <Line
            term={copy.MONTH_RENT}
            note={data.dates ? copy.datesCount(data.dates) : null}
            cents={data.rentCents}
          />
          <Line
            term={copy.COLLECTED}
            note={data.refunds ? copy.WITHOUT_REFUNDS : null}
            cents={data.paidCents}
          />
          {data.refunds > 0 && (
            <Line
              term={copy.REFUNDED_TO_RENTERS}
              note={copy.refundsCount(data.refunds)}
              cents={data.refundCents}
            />
          )}
          <Line
            term={copy.OWED}
            note={data.renters ? copy.rentersCount(data.renters) : null}
            cents={data.owedCents}
            warn={data.owedCents > 0}
          />
        </dl>
      )}
    </PanelBlock>
  );
}

RentalsBlock.propTypes = {
  services: PropTypes.shape({
    rentalsAdmin: PropTypes.shape({
      listRentals: PropTypes.func,
      listRecurringRentals: PropTypes.func,
      listRecurringCancellations: PropTypes.func,
      listRentPayments: PropTypes.func,
      listRates: PropTypes.func,
      listRentAgreements: PropTypes.func,
    }),
  }).isRequired,
  month: PropTypes.string.isRequired,
  today: PropTypes.string.isRequired,
};
