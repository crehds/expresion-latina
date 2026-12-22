/**
 * "Acuerdos" of one cancelled class (odd/tasks/cancellation-agreements S5): the students it
 * affects, each as "Por registrar", "Acordado" or "Se corrió", with the way to record, change or
 * remove their agreement, or to turn a shift into a make-up. "Registrar acuerdo" opens inside the
 * same panel; "Cancelar" brings the list back.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, SlideOver, SlideOverActions } from '../../../components';
import AgreementForm from './AgreementForm';
import RemoveAgreement from './RemoveAgreement';
import {
  AGREEMENTS, AGREEMENT_STATES, CHANGE_AGREEMENT, MAKEUP_BUTTON, MISS_NOTE, REGISTER_AGREEMENT,
  REMOVE_AGREEMENT, affectedSummary, agreementLine, cancelledAgreementFor, longClassLabel,
  postponedAgreementFor, postponedSubtitle, postponedSummary, reasonLine,
} from './coursesAdminCopy';

export default function CancellationAgreementsPanel({
  cancellation = null, postponed = false, rows, courses, holidays, today, skipClasses,
  coursesAdmin, onClose, onChanged,
}) {
  // `{ row, agreement }` while the form is open.
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);

  const counts = {
    shifted: rows.filter((r) => r.state === 'shifted').length,
    agreed: rows.filter((r) => r.state === 'agreed').length,
    pending: rows.filter((r) => r.state === 'pending').length,
  };

  const record = (args) => {
    const { id } = cancellation;
    const { planId } = editing.row;
    return postponed
      ? coursesAdmin.recordPostponementAgreement({ postponementId: id, planId, ...args })
      : coursesAdmin.recordAgreement({ cancellationId: id, planId, ...args });
  };
  const saved = async () => {
    setEditing(null);
    await onChanged();
  };

  const close = () => { setEditing(null); setRemoving(null); onClose(); };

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
              : cancelledAgreementFor(cancellation)}
          </p>
          <AgreementForm
            key={editing.row.planId}
            courseId={cancellation.courseId}
            agreement={editing.agreement}
            onRecord={record}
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
          {removing && (
            <RemoveAgreement
              key={removing.planId}
              agreementId={removing.agreement.id}
              personName={removing.personName}
              coursesAdmin={coursesAdmin}
              onRemoved={async () => { setRemoving(null); await onChanged(); }}
              onCancel={() => setRemoving(null)}
            />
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
    courseId: PropTypes.string,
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
  coursesAdmin: PropTypes.shape({
    recordAgreement: PropTypes.func,
    recordPostponementAgreement: PropTypes.func,
    removeAgreement: PropTypes.func,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired,
};
