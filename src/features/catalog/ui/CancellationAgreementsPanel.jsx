/**
 * "Acuerdos" of one cancelled class (odd/tasks/cancellation-agreements S5): the students it
 * affects, each as "Por registrar", "Acordado" or "Se corrió", with the way to record, change or
 * remove their agreement, or to turn a shift into a make-up. "Registrar acuerdo" opens inside the
 * same panel; "Cancelar" brings the list back.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, SlideOver, SlideOverActions } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { METHOD_LABEL } from '../../subscriptions/ui/subscriptionsCopy';
import AgreementForm from './AgreementForm';
import {
  AGREEMENTS, AGREEMENT_STATES, CHANGE_AGREEMENT, CONFIRM_REMOVE_AGREEMENT, MAKEUP_BUTTON,
  REGISTER_AGREEMENT, REMOVE_AGREEMENT, REMOVE_AGREEMENT_QUESTION, CANCEL, affectedSummary,
  COMPENSATION_IN_USE, MISS_NOTE, dayMonth, errorMessage, longClassLabel, postponedAgreementFor,
  postponedSubtitle, postponedSummary, reasonLine,
} from './coursesAdminCopy';

const money = (n) => `S/ ${n.toFixed(2)}`;

/** What was agreed, in one line. */
function agreementLine(a) {
  if (a.kind === 'refund') {
    return `Devolución de ${money(a.amount)} por ${METHOD_LABEL[a.method].toLowerCase()}, el ${dayMonth(a.refundedOn)}.`;
  }
  if (a.kind === 'discount') return `Descuento de ${money(a.amount)} en su próximo pago.`;
  return a.kind === 'makeup' ? 'Recupera en otro horario.' : 'Clases sin costo.';
}

export default function CancellationAgreementsPanel({
  cancellation = null, postponed = false, rows, courses, holidays, today, skipClasses,
  coursesAdmin, onClose, onChanged,
}) {
  // `{ row, agreement }` while the form is open.
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const [message, setMessage] = useState(null);

  const counts = {
    shifted: rows.filter((r) => r.state === 'shifted').length,
    agreed: rows.filter((r) => r.state === 'agreed').length,
    pending: rows.filter((r) => r.state === 'pending').length,
  };

  const saved = async () => {
    setEditing(null);
    await onChanged();
  };

  const remove = async (row) => {
    setMessage(null);
    const result = await coursesAdmin.removeAgreement(row.agreement.id);
    if (result.ok || result.code === RESULT_CODES.NOT_FOUND) {
      setRemoving(null);
      await onChanged();
    } else {
      const inUse = result.code === RESULT_CODES.IN_USE;
      setMessage(inUse ? COMPENSATION_IN_USE : errorMessage(result.code || RESULT_CODES.UNKNOWN));
    }
  };

  const close = () => { setEditing(null); setRemoving(null); setMessage(null); onClose(); };

  const button = (row) => {
    const open = (agreement) => setEditing({ row, agreement });
    if (row.state === 'pending') {
      return <Button size="sm" variant="primary" aria-label={`${REGISTER_AGREEMENT} con ${row.personName}`} onClick={() => open(null)}>{REGISTER_AGREEMENT}</Button>;
    }
    if (row.state === 'shifted') {
      return <Button size="sm" aria-label={`${row.personName} recupera en otro horario`} onClick={() => open(null)}>{MAKEUP_BUTTON}</Button>;
    }
    return (
      <>
        <Button size="sm" aria-label={`Cambiar el acuerdo con ${row.personName}`} onClick={() => open(row.agreement)}>{CHANGE_AGREEMENT}</Button>
        <Button size="sm" variant="danger" aria-label={`Quitar el acuerdo con ${row.personName}`} onClick={() => setRemoving(row)}>{REMOVE_AGREEMENT}</Button>
      </>
    );
  };

  return (
    <SlideOver
      open={Boolean(cancellation)}
      title={editing ? REGISTER_AGREEMENT : AGREEMENTS}
      subtitle={cancellation && (editing
        ? `${editing.row.personName} · ${editing.row.planText}`
        : (postponed && postponedSubtitle(cancellation))
          || [
            longClassLabel(cancellation.date, cancellation.startsAt),
            reasonLine(cancellation.reason),
          ]
            .filter(Boolean).join(' · '))}
      onClose={close}
    >
      {cancellation && editing && (
        <>
          <p className="text-md agreements__for">
            {postponed
              ? postponedAgreementFor(cancellation)
              : `Por la clase anulada del ${longClassLabel(cancellation.date, cancellation.startsAt).toLowerCase()}.`}
          </p>
          <AgreementForm
            key={editing.row.planId}
            cancellation={cancellation}
            postponed={postponed}
            plan={editing.row}
            agreement={editing.agreement}
            coursesAdmin={coursesAdmin}
            onSaved={saved}
            onCancel={() => setEditing(null)}
            courses={courses}
            holidays={holidays}
            today={today}
            skipClasses={skipClasses}
          />
        </>
      )}
      {cancellation && !editing && (
        <div className="agreements">
          <p className="text-md">{postponed ? postponedSummary({ total: rows.length, ...counts }) : affectedSummary(counts)}</p>
          {message && <p className="courses-admin__alert text-md" role="alert">{message}</p>}
          {removing && (
            <div role="group" aria-label="Confirmar acuerdo" className="course-detail__confirm">
              <p>{REMOVE_AGREEMENT_QUESTION(removing.personName)}</p>
              <Button variant="danger" onClick={() => remove(removing)}>{CONFIRM_REMOVE_AGREEMENT}</Button>
              <Button onClick={() => setRemoving(null)}>{CANCEL}</Button>
            </div>
          )}
          <ul className="agreements__list">
            {rows.map((row) => (
              <li key={row.planId} className="agreements__row">
                <div className="agreements__head">
                  <div className="agreements__who">
                    <span>{row.personName}</span>
                    <span className="class-replacement__muted">{row.planText}</span>
                  </div>
                  <span className={`class-replacement__chip agreements__state agreements__state--${row.state}`}>{AGREEMENT_STATES[row.state]}</span>
                </div>
                {(row.detail || row.agreement) && (
                  <span className="class-replacement__muted">{row.detail ?? agreementLine(row.agreement)}</span>
                )}
                <div className="agreements__actions">{button(row)}</div>
              </li>
            ))}
          </ul>
          {postponed && <p className="class-replacement__muted text-md" role="note">{MISS_NOTE}</p>}
          <SlideOverActions><Button onClick={close}>Cerrar</Button></SlideOverActions>
        </div>
      )}
    </SlideOver>
  );
}

CancellationAgreementsPanel.propTypes = {
  /** The cancelled class (with `id`), or the postponement when `postponed`; null: closed. */
  cancellation: PropTypes.shape({
    id: PropTypes.string,
    date: PropTypes.string,
    startsAt: PropTypes.string,
    reason: PropTypes.shape({}),
  }),
  /** The class is a postponed one: its students are the marked ones, with their own wording. */
  postponed: PropTypes.bool,
  /** Each affected plan: `affectedPlans` rows plus `planText` and `detail` lines. */
  rows: PropTypes.arrayOf(PropTypes.shape({
    planId: PropTypes.string, personName: PropTypes.string, state: PropTypes.string,
  })).isRequired,
  /** For the form: every course, the holidays, today and the classes a make-up cannot take. */
  courses: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  holidays: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  today: PropTypes.string.isRequired,
  skipClasses: PropTypes.instanceOf(Set).isRequired,
  coursesAdmin: PropTypes.shape({ removeAgreement: PropTypes.func }).isRequired,
  onClose: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired,
};
