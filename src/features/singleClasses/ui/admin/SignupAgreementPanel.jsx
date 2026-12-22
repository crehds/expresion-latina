/**
 * "Registrar acuerdo" of one person of a cancelled or postponed single class
 * (odd/tasks/single-class-rental-changes S1 S2): the form of a course class with its own words,
 * proposing what the person paid. It reads the courses when it opens: a make-up or the classes at
 * no cost are of a course. A recorded agreement can also be removed here.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useContext, useEffect, useState,
} from 'react';

import { Button, PageState, SlideOver } from '../../../../components';
import BackendContext from '../../../../shared/backend/BackendContext';
import { todayInLima } from '../../../../shared/limaCalendar';
import AgreementForm from '../../../catalog/ui/AgreementForm';
import RemoveAgreement from '../../../catalog/ui/RemoveAgreement';
import { loadCoursesData, namedCourses } from '../../../catalog/ui/CoursesAdminData';
import { REGISTER_AGREEMENT, REMOVE_AGREEMENT } from '../../../catalog/ui/coursesAdminCopy';
import * as copy from './singleClassesCopy';

function SignupAgreement({
  klass, signup, coursesAdmin, onClose, onSaved,
}) {
  const { services } = useContext(BackendContext);
  const [state, setState] = useState({ status: 'loading' });
  const [removing, setRemoving] = useState(false);
  const { agreement } = signup;

  const load = useCallback(async () => {
    setState({ status: 'loading' });
    const result = await loadCoursesData(services.catalog, coursesAdmin);
    setState(result.ok ? { status: 'ready', data: result.data } : { status: 'error' });
  }, [services, coursesAdmin]);
  useEffect(() => { load(); }, [load]);

  if (state.status !== 'ready') {
    return state.status === 'loading'
      ? <PageState kind="loading" message={copy.LOADING} />
      : <PageState kind="error" message={copy.AGREEMENT_DATA_ERROR} onRetry={load} />;
  }
  const { data } = state;
  return (
    <>
      <p className="text-md agreements__for">{copy.signupAgreementFor(klass)}</p>
      {agreement && !removing && (
        <Button size="sm" variant="danger" className="single-classes__remove" onClick={() => setRemoving(true)}>
          {REMOVE_AGREEMENT}
        </Button>
      )}
      {removing && (
        <RemoveAgreement
          agreementId={agreement.id}
          personName={signup.fullName}
          coursesAdmin={coursesAdmin}
          onRemoved={onSaved}
          onCancel={() => setRemoving(false)}
        />
      )}
      <AgreementForm
        agreement={agreement}
        suggestedAmount={signup.paid}
        kinds={copy.SIGNUP_AGREEMENT_KINDS}
        hints={copy.SIGNUP_AGREEMENT_HINTS}
        courses={namedCourses(data)}
        holidays={data.holidays}
        today={todayInLima(new Date())}
        skipClasses={new Set([...data.classCancellations, ...data.classPostponements]
          .map((c) => `${c.course_id}|${c.date}|${c.starts_at.slice(0, 5)}`))}
        onRecord={(args) => coursesAdmin.recordSignupAgreement({
          signupId: signup.subscriptionId, ...args,
        })}
        onSaved={onSaved}
        onCancel={onClose}
      />
    </>
  );
}

const klassShape = PropTypes.shape({
  day: PropTypes.string,
  startsAt: PropTypes.string,
  cancelledAt: PropTypes.string,
  postponements: PropTypes.arrayOf(PropTypes.shape({ day: PropTypes.string })),
});
const signupShape = PropTypes.shape({
  subscriptionId: PropTypes.string,
  fullName: PropTypes.string,
  paid: PropTypes.number,
  agreement: PropTypes.shape({ id: PropTypes.string }),
});
const adminShape = PropTypes.shape({
  recordSignupAgreement: PropTypes.func, removeAgreement: PropTypes.func,
});

SignupAgreement.propTypes = {
  klass: klassShape.isRequired,
  signup: signupShape.isRequired,
  coursesAdmin: adminShape.isRequired,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};

/** `signup` is the person's sign-up with its `agreement` (null: a new one); null: closed. */
export default function SignupAgreementPanel({
  klass, signup = null, coursesAdmin, onClose, onChanged,
}) {
  const saved = async () => {
    onClose();
    await onChanged();
  };
  return (
    <SlideOver
      open={Boolean(signup)}
      title={REGISTER_AGREEMENT}
      subtitle={signup && copy.agreementSubtitle(signup)}
      onClose={onClose}
    >
      {signup && (
        <SignupAgreement
          key={signup.subscriptionId}
          klass={klass}
          signup={signup}
          coursesAdmin={coursesAdmin}
          onClose={onClose}
          onSaved={saved}
        />
      )}
    </SlideOver>
  );
}

SignupAgreementPanel.propTypes = {
  klass: klassShape.isRequired,
  signup: signupShape,
  coursesAdmin: adminShape.isRequired,
  onClose: PropTypes.func.isRequired,
  onChanged: PropTypes.func.isRequired,
};
