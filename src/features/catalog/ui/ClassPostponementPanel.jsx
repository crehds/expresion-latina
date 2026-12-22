/**
 * "Postergar clase" (odd/tasks/class-postponements S5 S6 S8): moves one class of a course to
 * another date and hours in the same room, with its reason. A class already moved can be
 * moved again from here, without undoing it first.
 */
import PropTypes from 'prop-types';

import { SlideOver } from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { outsideClashes } from '../domain/classPostponements';
import PostponeClassForm from './PostponeClassForm';
import {
  POSTPONE_CLASS_FORM, POSTPONE_MARKED, POSTPONE_OVERLAP, enrolledLine, longClassLabel,
  postponeNote,
} from './coursesAdminCopy';

const REFUSALS = {
  [RESULT_CODES.OVERLAP]: POSTPONE_OVERLAP,
  [RESULT_CODES.IN_USE]: POSTPONE_MARKED,
};

export default function ClassPostponementPanel({
  target = null, roomName = undefined, enrolled, coursesAdmin, onClose, onChanged,
}) {
  const moved = target?.postponement ?? null;
  // The class's own key: where it was before any move.
  const key = moved ?? target;
  const findClashes = async ({ newDate, startsAt, endsAt }) => {
    const asked = await coursesAdmin.postponementClashes({
      date: newDate, startsAt, endsAt, excludeId: moved?.id,
    });
    return asked.ok
      ? {
        ...asked,
        data: outsideClashes(asked.data, { date: key.date, startsAt: key.startsAt, newDate }),
      }
      : asked;
  };
  const save = async ({ newDate, startsAt, endsAt }, why) => {
    const slot = { newDate, newStartsAt: startsAt, newEndsAt: endsAt };
    const result = moved
      ? await coursesAdmin.repostponeClass(moved.id, { ...slot, ...why })
      : await coursesAdmin.postponeClass({
        courseId: target.courseId, date: key.date, startsAt: key.startsAt, ...slot, ...why,
      });
    if (result.ok) {
      onClose();
      await onChanged();
    }
    return result;
  };
  return (
    <SlideOver open={Boolean(target)} title={POSTPONE_CLASS_FORM} onClose={onClose}>
      {target && (
        <PostponeClassForm
          key={`${target.date}|${target.startsAt}`}
          initial={{
            newDate: moved ? target.date : '',
            startsAt: target.startsAt,
            endsAt: target.endsAt,
            reason: moved?.reason,
          }}
          intro={<p className="text-md">{longClassLabel(target.date, target.startsAt)}</p>}
          roomName={roomName}
          affects={enrolledLine(enrolled)}
          noteOf={(newDate) => newDate && postponeNote(newDate)}
          coursesAdmin={coursesAdmin}
          findClashes={findClashes}
          onSave={save}
          refusals={REFUSALS}
          onCancel={onClose}
        />
      )}
    </SlideOver>
  );
}

ClassPostponementPanel.propTypes = {
  /** The class as listed: `{ courseId, date, startsAt, endsAt, postponement? }`; null: closed. */
  target: PropTypes.shape({
    courseId: PropTypes.string,
    date: PropTypes.string,
    startsAt: PropTypes.string,
    endsAt: PropTypes.string,
    postponement: PropTypes.shape({ id: PropTypes.string, reason: PropTypes.shape({}) }),
  }),
  /** The course's room, named in "Sigue en el …". */
  roomName: PropTypes.string,
  /** How many plans have this class. */
  enrolled: PropTypes.number.isRequired,
  coursesAdmin: PropTypes.shape({
    listChangeReasons: PropTypes.func,
    postponementClashes: PropTypes.func,
    postponeClass: PropTypes.func,
    repostponeClass: PropTypes.func,
  }).isRequired,
  onClose: PropTypes.func.isRequired,
  /** Reads the data again after a move. */
  onChanged: PropTypes.func.isRequired,
};
