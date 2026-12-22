/**
 * "Anular clase" and "Postergar clase" of a single class (odd/tasks/single-class-rental-changes
 * S1 S2): the forms of a course class, saying who is affected here. `changing` is 'cancel',
 * 'postpone' or null (both closed).
 */
import PropTypes from 'prop-types';

import { SlideOver } from '../../../../components';
import CancelClassForm from '../../../catalog/ui/CancelClassForm';
import PostponeClassForm from '../../../catalog/ui/PostponeClassForm';
import { AFFECTS_TITLE, POSTPONE_CLASS_FORM } from '../../../catalog/ui/coursesAdminCopy';
import * as copy from './singleClassesCopy';

export default function ClassChangePanels({
  klass, paid, unpaid, roomName = undefined, changing = null, admin, coursesAdmin, onClose,
  onChanged,
}) {
  const people = paid + unpaid;
  const finish = async (result) => {
    if (result.ok) {
      onClose();
      await onChanged();
    }
    return result;
  };
  const cancel = async (why) => {
    const result = await finish(await admin.cancel(klass.id, why));
    return result.ok ? result : { ...result, message: copy.CANCEL_REFUSALS[result.code] };
  };
  const slotOf = ({ newDate, startsAt, endsAt }) => ({ day: newDate, startsAt, endsAt });

  return (
    <>
      <SlideOver
        open={changing === 'cancel'}
        title={copy.CANCEL_CLASS}
        subtitle={copy.changeSubtitle(klass)}
        onClose={onClose}
      >
        {changing === 'cancel' && (
          <CancelClassForm coursesAdmin={coursesAdmin} onSubmit={cancel} onCancel={onClose}>
            <section className="cancel-affects" aria-labelledby="single-cancel-affects">
              <h3 className="text-md" id="single-cancel-affects">{AFFECTS_TITLE}</h3>
              {people === 0 && <p className="text-md">{copy.NOBODY_SIGNED_UP}</p>}
              {paid > 0 && <p className="text-md">{copy.cancelPaidLine(paid)}</p>}
              {unpaid > 0 && <p className="text-md">{copy.cancelUnpaidLine(unpaid)}</p>}
              <p role="note">{copy.CANCEL_NOTE}</p>
            </section>
          </CancelClassForm>
        )}
      </SlideOver>
      <SlideOver
        open={changing === 'postpone'}
        title={POSTPONE_CLASS_FORM}
        subtitle={copy.changeSubtitle(klass)}
        onClose={onClose}
      >
        {changing === 'postpone' && (
          <PostponeClassForm
            initial={klass}
            roomName={roomName}
            affects={people ? copy.postponeLine(people) : copy.NOBODY_SIGNED_UP}
            noteOf={() => (people ? copy.POSTPONE_NOTE : null)}
            coursesAdmin={coursesAdmin}
            findClashes={(slot) => admin.clashes({ ...slotOf(slot), excludeId: klass.id })}
            onSave={async (slot, why) => finish(
              await admin.postpone(klass.id, { ...slotOf(slot), ...why }),
            )}
            refusals={copy.POSTPONE_REFUSALS}
            onCancel={onClose}
          />
        )}
      </SlideOver>
    </>
  );
}

ClassChangePanels.propTypes = {
  klass: PropTypes.shape({
    id: PropTypes.string,
    name: PropTypes.string,
    day: PropTypes.string,
    startsAt: PropTypes.string,
    endsAt: PropTypes.string,
  }).isRequired,
  /** How many of its live sign-ups paid, and how many did not. */
  paid: PropTypes.number.isRequired,
  unpaid: PropTypes.number.isRequired,
  roomName: PropTypes.string,
  changing: PropTypes.oneOf(['cancel', 'postpone']),
  admin: PropTypes.shape({
    cancel: PropTypes.func, postpone: PropTypes.func, clashes: PropTypes.func,
  }).isRequired,
  coursesAdmin: PropTypes.shape({ listChangeReasons: PropTypes.func }).isRequired,
  onClose: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired,
};
