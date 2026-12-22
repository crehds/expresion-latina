import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';

import { Page, PageState } from '../../components';
import { useSession } from '../../features/accounts/composition/SessionProvider';
import startSession from '../../features/accounts/ui/startSession';
import { useContent } from '../../features/catalog/composition/ContentProvider';
import ClassAside from '../../features/singleClasses/ui/public/ClassAside';
import GuestSignUpForm from '../../features/singleClasses/ui/public/GuestSignUpForm';
import MemberSignUpForm from '../../features/singleClasses/ui/public/MemberSignUpForm';
import {
  CancelledPanel, FullPanel, GonePanel, MovedNotice, SentPanel,
} from '../../features/singleClasses/ui/public/ResultPanels';
import { COPY } from '../../features/singleClasses/ui/public/singleClassCopy';
import useBack from '../../shared/navigation/useBack';

import '../Enroll/css/enroll.css';

/**
 * The public page of one single class (odd/tasks/business-model-d5-single-classes S2, S5, S11,
 * S12): the class, and the form to sign up for it. A visitor signs up with no account; a signed-in
 * person signs up as themselves. The class comes from the public catalog (the view
 * `single_class_offers` the schedule is read from too): it is gone once it ends. A cancelled one
 * says so, and a postponed one says the date it had (odd/tasks/single-class-rental-changes S1 S2).
 */
export default function SingleClass() {
  const { classId } = useParams();
  const content = useContent();
  const session = useSession();
  const { start, status, profile } = session;
  const back = useBack({ to: '/schedules', label: COPY.back });
  // 'ok', 'full' or 'not_found': what the sign-up answered.
  const [outcome, setOutcome] = useState(null);

  useEffect(() => { startSession({ start }); }, [start]);

  const frame = (title, lead, body) => (
    <Page title={title} lead={lead} className="enroll single-class">
      <Link className="enroll__back" to={back.to}>
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        {back.label}
      </Link>
      {body}
    </Page>
  );
  const layout = (...children) => <div className="enroll__layout">{children}</div>;

  if (content.status === 'loading') {
    const loading = <PageState kind="loading" message="Cargando la clase…" />;
    return frame('Clase suelta', undefined, loading);
  }
  if (content.status !== 'ready') {
    const failed = (
      <PageState kind="error" message="No pudimos cargar la clase. Inténtalo de nuevo." onRetry={content.retry} />
    );
    return frame('Clase suelta', undefined, failed);
  }

  const whatsapp = {
    link: content.whatsappLink ?? null, number: content.studio?.whatsapp ?? null,
  };
  const cancelled = content.cancelledSingleClasses?.find((single) => single.id === classId);
  if (cancelled) {
    return frame(
      cancelled.name,
      COPY.leadFull(cancelled),
      <CancelledPanel single={cancelled} whatsapp={whatsapp} />,
    );
  }

  const offer = (content.singleClasses ?? []).find((single) => single.id === classId);
  if (!offer || outcome === 'not_found') {
    return frame('Clase suelta', undefined, layout(<GonePanel key="gone" />));
  }

  const aside = (
    <ClassAside
      key="aside"
      offer={offer}
      genreName={content.getGenreById(offer.genreId)?.name}
      teacherName={content.getTeacherById(offer.teacherId)?.name}
    />
  );
  const member = status === 'signed-in';
  const visitor = status === 'signed-out' || (status === 'error' && !session.session);

  if (outcome === 'ok') {
    const sent = <SentPanel key="sent" offer={offer} whatsapp={whatsapp} member={member} />;
    return frame('Inscripción enviada', COPY.leadSent, layout(sent, aside));
  }

  // A postponed class says so above what the page shows.
  const withMove = (panel) => (offer.movedFrom ? (
    <div key="main" className="single-class__sent">
      <MovedNotice offer={offer} />
      {panel}
    </div>
  ) : panel);

  if (outcome === 'full' || offer.placesLeft <= 0) {
    const full = <FullPanel key="full" places={offer.places} />;
    return frame(offer.name, COPY.leadFull(offer), layout(withMove(full), aside));
  }

  let form;
  if (member && profile) {
    form = (
      <div key="form" className="enroll__card single-class__card">
        <h2 className="enroll__heading">{COPY.memberTitle}</h2>
        <MemberSignUpForm
          classId={offer.id}
          name={profile.fullName}
          email={session.session?.email ?? ''}
          onDone={setOutcome}
          onSignOut={() => session.signOut()}
        />
      </div>
    );
  } else if (visitor) {
    form = (
      <div key="form" className="enroll__card single-class__card">
        <h2 className="enroll__heading">{COPY.guestTitle}</h2>
        <GuestSignUpForm classId={offer.id} onDone={setOutcome} />
      </div>
    );
  } else {
    form = <PageState key="form" kind="loading" message="Cargando tu sesión…" />;
  }

  return frame(offer.name, COPY.lead, layout(withMove(form), aside));
}
