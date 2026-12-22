/**
 * "Acuerdos" of one cancelled class (odd/tasks/cancellation-agreements S5): the students it
 * affects, each as "Por registrar", "Acordado" or "Se corrió", with the way to record, change or
 * remove their agreement, or to turn a shift into a make-up. "Registrar acuerdo" opens inside the
 * same panel; "Cancelar" brings the list back. A postponed class lists who was marked, and a
 * replaced one everyone enrolled, where nobody owes an agreement (`cause`).
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, SlideOver, SlideOverActions } from '../../../components';
import AgreementForm from './AgreementForm';
import RemoveAgreement from './RemoveAgreement';
import {
  AGREEMENTS, AGREEMENT_STATES, CHANGE_AGREEMENT, MAKEUP_BUTTON, MISS_NOTE, REGISTER_AGREEMENT,
  REMOVE_AGREEMENT, REPLACEMENT_AGREEMENTS_NOTE, affectedSummary, agreementLine,
  cancelledAgreementFor, longClassLabel, postponedAgreementFor, postponedSubtitle, postponedSummary,
  reasonLine, replacementAgreementFor, replacementSubtitle, replacementSummary,
} from './coursesAdminCopy';

// What the panel says and calls for each reason to agree something.
const CAUSES = {
  cancellation: {
    subtitle: (c) => [longClassLabel(c.date, c.startsAt), reasonLine(c.reason)].filter(Boolean).join(' · '),
    agreementFor: cancelledAgreementFor,
    summary: affectedSummary,
    note: null,
    record: (admin, cancellationId, args) => admin.recordAgreement({ cancellationId, ...args }),
  },
  postponement: {
    subtitle: postponedSubtitle,
    agreementFor: postponedAgreementFor,
    summary: postponedSummary,
    note: MISS_NOTE,
    record: (admin, postponementId, args) => (
      admin.recordPostponementAgreement({ postponementId, ...args })),
  },
  replacement: {
    subtitle: replacementSubtitle,
    agreementFor: replacementAgreementFor,
    summary: replacementSummary,
    note: REPLACEMENT_AGREEMENTS_NOTE,
    record: (admin, replacementId, args) => (
      admin.recordReplacementAgreement({ replacementId, ...args })),
  },
};

export default function CancellationAgreementsPanel({
  cancellation = null, cause = 'cancellation', rows, courses, holidays, today, skipClasses,
  coursesAdmin, onClose, onChanged,
}) {
  // `{ row, agreement }` while the form is open.
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);

  const says = CAUSES[cause];
  const counts = {
    total: rows.length,
    shifted: rows.filter((r) => r.state === 'shifted').length,
    agreed: rows.filter((r) => r.state === 'agreed').length,
    pending: rows.filter((r) => r.state === 'pending').length,
  };

  const record = (args) => says.record(
    coursesAdmin,
    cancellation.id,
    { planId: editing.row.planId, ...args },
  );
  const saved = async () => {
    setEditing(null);
    await onChanged();
  };

  const close = () => { setEditing(null); setRemoving(null); onClose(); };

  const button = (row) => {
    const open = (agreement) => setEditing({ row, agreement });
    if (row.state === 'pending' || row.state === 'open') {
      return <Button size="sm" variant={row.state === 'pending' ? 'primary' : undefined} aria-label={`${REGISTER_AGREEMENT} con ${row.personName}`} onClick={() => open(null)}>{REGISTER_AGREEMENT}</Button>;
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
        : says.subtitle(cancellation))}
      onClose={close}
    >
      {cancellation && editing && (
        <>
          <p className="text-md agreements__for">{says.agreementFor(cancellation)}</p>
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
          <p className="text-md">{says.summary(counts)}</p>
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
                  {row.state !== 'open' && (
                    <span className={`class-replacement__chip agreements__state agreements__state--${row.state}`}>{AGREEMENT_STATES[row.state]}</span>
                  )}
                </div>
                {(row.detail || row.agreement) && (
                  <span className="class-replacement__muted">{row.detail ?? agreementLine(row.agreement)}</span>
                )}
                <div className="agreements__actions">{button(row)}</div>
              </li>
            ))}
          </ul>
          {says.note && <p className="class-replacement__muted agreements__note" role="note">{says.note}</p>}
          <SlideOverActions><Button onClick={close}>Cerrar</Button></SlideOverActions>
        </div>
      )}
    </SlideOver>
  );
}

CancellationAgreementsPanel.propTypes = {
  /** The cancelled class, the postponement or the replacement (with `id`); null: closed. */
  cancellation: PropTypes.shape({
    id: PropTypes.string,
    courseId: PropTypes.string,
    date: PropTypes.string,
    startsAt: PropTypes.string,
    reason: PropTypes.shape({}),
  }),
  cause: PropTypes.oneOf(['cancellation', 'postponement', 'replacement']),
  /**
   * Each affected plan: `affectedPlans`, `missRows` or `enrolledPlans` rows plus `planText` and
   * `detail` lines.
   */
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
    recordReplacementAgreement: PropTypes.func,
    removeAgreement: PropTypes.func,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired,
};
