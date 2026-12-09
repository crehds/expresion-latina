/**
 * The Membresía tab of the person file (S15): the state line with "Registrar pago", and the
 * payments of the account as a table (cards on a phone) with Editar and Eliminar. Registering and
 * editing happen in the side panel; deleting asks first, under the row. After a change the file
 * is read again through `reload`, so what is shown is what is stored.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, SlideOver } from '../../../../components';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { todayInLima } from '../../../../shared/limaCalendar';
import useMembership from '../../../membership/composition/useMembership';
import { periodDays, periodState } from '../../../membership/domain/rules';
import PeriodForm from '../../../membership/ui/PeriodForm';
import {
  ACTIVE,
  ADD_PERIOD,
  CREATE_PERIOD_TITLE,
  DELETE_PERIOD,
  EDIT_PERIOD,
  EDIT_PERIOD_TITLE,
  INACTIVE,
  NO_PERIODS,
  PERIODS_TITLE,
  PERIOD_GONE,
  PERIOD_STATE_LABEL,
  deletePeriodLabel,
  editPeriodLabel,
  paymentLine,
  periodDaysText,
  periodRangeText,
} from '../../../membership/ui/membershipCopy';
import DeletePaymentConfirm from './DeletePaymentConfirm';

const CHIP = { past: '', current: ' person-file__chip--violet', upcoming: ' person-file__chip--outline' };
const HEADERS = ['Pago', 'Duración', 'Estado', 'Acciones'];

export default function MembershipTab({ person, periods, reload }) {
  const membership = useMembership();
  const [panel, setPanel] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const [notice, setNotice] = useState(null);
  const today = todayInLima(new Date());

  // Reads again when the stored payments may differ from the screen; says whether to close. A
  // payment deleted elsewhere closes too, and the tab says so above the list read again.
  const settle = async (result) => {
    const gone = result.code === RESULT_CODES.NOT_FOUND;
    setNotice(gone ? PERIOD_GONE : null);
    if (result.ok || gone || result.code === RESULT_CODES.OVERLAP) await reload();
    return result.ok || gone;
  };
  const save = async (values) => {
    const result = await (panel.period
      ? membership.updatePeriod(panel.period.id, values)
      : membership.createPeriod({ memberId: person.accountId, ...values }));
    if (await settle(result)) setPanel(null);
    return result;
  };
  const erase = async (id) => {
    const result = await membership.deletePeriod(id);
    if (await settle(result)) setDeleting(null);
    return result;
  };
  // The notice is about the last action: a new one takes it away.
  const openPanel = (next) => { setNotice(null); setPanel(next); };
  const askDelete = (id) => { setNotice(null); setDeleting(id); };

  return (
    <>
      <div className="person-file__pass-head">
        <p className="text-md person-file__pass-state">
          <span className="person-file__chip">{person.isActive ? ACTIVE : INACTIVE}</span>
          <strong>{paymentLine(person)}</strong>
        </p>
        <Button variant="primary" onClick={() => openPanel({})}>{ADD_PERIOD}</Button>
      </div>
      <h3 className="text-md person-file__pass-title">{PERIODS_TITLE}</h3>
      {notice && <p className="text-md" role="status">{notice}</p>}
      <div className="person-file__periods data-table">
        <table className="data-table__table">
          <caption className="sr-only">{PERIODS_TITLE}</caption>
          <thead>
            <tr>
              {HEADERS.map((h) => <th key={h} scope="col" className="data-table__head">{h}</th>)}
            </tr>
          </thead>
          <tbody>
            {periods.length === 0 && (
              <tr><td className="data-table__empty" colSpan={HEADERS.length}>{NO_PERIODS}</td></tr>
            )}
            {periods.map((period) => {
              const range = periodRangeText(period.startsOn, period.endsOn);
              const state = periodState(period, today);
              return (
                <tr key={period.id}>
                  <td className="data-table__cell person-file__period-range">
                    {range}
                    {deleting === period.id && (
                      <DeletePaymentConfirm
                        onConfirm={() => erase(period.id)}
                        onCancel={() => setDeleting(null)}
                      />
                    )}
                  </td>
                  <td className="data-table__cell person-file__period-days">{periodDaysText(periodDays(period))}</td>
                  <td className="data-table__cell person-file__period-state">
                    <span className={`person-file__chip${CHIP[state]}`}>{PERIOD_STATE_LABEL[state]}</span>
                  </td>
                  <td className="data-table__cell person-file__period-actions">
                    <Button
                      aria-label={editPeriodLabel(range)}
                      onClick={() => openPanel({ period })}
                    >
                      {EDIT_PERIOD}
                    </Button>
                    <Button
                      variant="ghost"
                      aria-label={deletePeriodLabel(range)}
                      onClick={() => askDelete(period.id)}
                    >
                      {DELETE_PERIOD}
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <SlideOver
        open={Boolean(panel)}
        title={panel?.period ? EDIT_PERIOD_TITLE : CREATE_PERIOD_TITLE}
        subtitle={person.fullName}
        onClose={() => setPanel(null)}
      >
        {panel && (
          <PeriodForm
            key={panel.period?.id ?? 'new'}
            period={panel.period}
            periods={periods}
            onSubmit={save}
            onCancel={() => setPanel(null)}
          />
        )}
      </SlideOver>
    </>
  );
}

MembershipTab.propTypes = {
  person: PropTypes.shape({
    accountId: PropTypes.string,
    fullName: PropTypes.string,
    isActive: PropTypes.bool,
    paidUntil: PropTypes.string,
  }).isRequired,
  periods: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  reload: PropTypes.func.isRequired,
};
