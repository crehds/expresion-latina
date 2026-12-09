import PropTypes from 'prop-types';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useSearchParams } from 'react-router-dom';

import { Button, Page, PageState } from '../../components';
import { useSession } from '../../features/accounts/composition/SessionProvider';
import startSession from '../../features/accounts/ui/startSession';
import { useContent } from '../../features/catalog/composition/ContentProvider';
import useMySubscriptions from '../../features/subscriptions/composition/useMySubscriptions';
import usePublicOffers from '../../features/subscriptions/ui/public/usePublicOffers';
import { formatSoles } from '../../features/subscriptions/ui/subscriptionsCopy';
import OfferDetail, { WhatsApp } from './components/OfferDetail';
import OfferPicker from './components/OfferPicker';

import './css/enroll.css';

const ERROR_TEXT = {
  NOT_FOUND: 'No pudimos registrar tu solicitud: la oferta cambió o tu cuenta todavía no tiene ficha de alumno. Actualizamos las opciones; si sigue igual, escríbenos por WhatsApp.',
  DUPLICATE: 'Ya tienes una solicitud o una inscripción en este ciclo. Revísala en Mi cuenta.',
  INVALID: 'Este ciclo todavía no tiene precio. Escríbenos por WhatsApp.',
  FORBIDDEN: 'Tu sesión terminó. Ingresa de nuevo para enviar tu solicitud.',
};
const GENERIC_ERROR = 'No pudimos enviar tu solicitud. Inténtalo de nuevo.';

function Summary({ offer, withClasses = false, state = null }) {
  const rows = [
    ['Inscripción', offer.name, true],
    ['Plan', `Ciclo completo de ${offer.cycleLabel}`, false],
    ...(withClasses ? [['Clases', String((offer.classes ?? []).length), false]] : []),
    ['Precio', formatSoles(offer.price), true],
    ...(state ? [['Estado', state, false]] : []),
  ];
  return (
    <dl className="enroll__summary">
      {rows.map(([label, value, strong]) => (
        <div key={label} className="enroll__summary-row">
          <dt>{label}</dt>
          <dd className={strong ? 'enroll__strong' : undefined}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function Sent({ offer, whatsapp }) {
  const heading = useRef(null);
  // The form that was sent is gone: keyboard and screen reader users land on the new screen.
  useEffect(() => { heading.current?.focus(); }, []);
  return (
    <Page title="Solicitud enviada" lead="Falta un paso: el pago. Aquí tienes cómo hacerlo." className="enroll">
      <div className="enroll__layout">
        <div className="enroll__main">
          <section className="enroll__card" aria-labelledby="enroll-received">
            <span className="enroll__chip">Pendiente</span>
            <h2 id="enroll-received" className="enroll__heading" ref={heading} tabIndex={-1}>Recibimos tu solicitud</h2>
            <p className="enroll__text">
              {`Tu inscripción en ${offer.name} (Ciclo completo de ${offer.cycleLabel}, ${formatSoles(offer.price)}) está pendiente. Todavía no tienes un lugar en la lista de la clase: lo tendrás cuando la academia confirme tu pago.`}
            </p>
          </section>
          <section className="enroll__step" aria-labelledby="enroll-how">
            <h2 id="enroll-how" className="enroll__heading">Cómo pagar</h2>
            <p className="enroll__strong enroll__text">{`Monto: ${formatSoles(offer.price)}`}</p>
            <ol className="enroll__how">
              <li>
                <span className="enroll__strong">1. Paga por QR o por transferencia</span>
                <span className="enroll__text">También puedes pagar en efectivo en la academia.</span>
              </li>
              <li>
                <span className="enroll__strong">2. Envía el comprobante por WhatsApp</span>
                <span className="enroll__text"><WhatsApp whatsapp={whatsapp} /></span>
              </li>
              <li>
                <span className="enroll__strong">3. La academia confirma tu pago</span>
                <span className="enroll__text">
                  El estado pasa de «Pendiente» a «Confirmada» y lo ves en Mi cuenta.
                </span>
              </li>
            </ol>
          </section>
        </div>
        <aside className="enroll__aside" aria-labelledby="enroll-request">
          <h2 id="enroll-request" className="enroll__heading enroll__heading--sm">Tu solicitud</h2>
          <Summary offer={offer} state="Pendiente" />
          <p className="enroll__note">
            Mientras esté pendiente, puedes anular tu solicitud desde Mi cuenta.
          </p>
          <Link className="enroll__button" to="/account">Ir a Mi cuenta</Link>
        </aside>
      </div>
    </Page>
  );
}

const offerShape = PropTypes.shape({
  name: PropTypes.string.isRequired,
  cycleLabel: PropTypes.string.isRequired,
  price: PropTypes.number.isRequired,
  classes: PropTypes.arrayOf(PropTypes.shape({ date: PropTypes.string })),
});
Summary.propTypes = {
  offer: offerShape.isRequired,
  withClasses: PropTypes.bool,
  state: PropTypes.string,
};
Sent.propTypes = {
  offer: offerShape.isRequired,
  whatsapp: PropTypes.shape({ link: PropTypes.string, number: PropTypes.string }).isRequired,
};

/**
 * The public enrollment (odd/tasks/business-model-d3-people S7). The web offers the full cycle of
 * a course or a package, never a part of it; `?course=<id>` or `?package=<id>` preselects. A
 * member sends the request (pending until the academy confirms the payment); a visitor is asked
 * to sign in and to choose again when they come back.
 */
export default function Enroll() {
  const session = useSession();
  const { start, status } = session;
  const [params] = useSearchParams();
  const { pathname, search } = useLocation();
  const mine = useMySubscriptions();
  const content = useContent();
  const { status: offersStatus, offers, reload } = usePublicOffers();
  const [kind, setKind] = useState(params.get('package') ? 'package' : 'course');
  const [pickedId, setPickedId] = useState(params.get('package') ?? params.get('course'));
  const [sending, setSending] = useState(false);
  const [error, setError] = useState(null);
  const [sent, setSent] = useState(null);

  useEffect(() => { startSession({ start }); }, [start]);

  const whatsapp = { link: content.whatsappLink ?? null, number: content.studio?.whatsapp ?? null };
  const list = kind === 'course' ? offers.courses : offers.packages;
  // An offer that is gone (or never was) falls to the first one of its kind.
  const current = list.find((offer) => offer.id === pickedId) ?? list[0];

  const visitor = status === 'signed-out' || (status === 'error' && !session.session);
  const member = status === 'signed-in';

  const send = async () => {
    setSending(true);
    setError(null);
    const result = kind === 'course'
      ? await mine.requestCourse(current.id)
      : await mine.requestPackage(current.id);
    setSending(false);
    if (result.ok) {
      setSent(current);
      return;
    }
    setError(ERROR_TEXT[result.code] ?? GENERIC_ERROR);
    // The offer may be gone or changed: show the one the database offers now.
    if (result.code === 'NOT_FOUND' || result.code === 'INVALID') reload();
  };

  if (sent) return <Sent offer={sent} whatsapp={whatsapp} />;

  const lead = member
    ? 'Elige un curso o un paquete y envía tu solicitud. El pago lo haces fuera de la web.'
    : 'Elige un curso o un paquete y envía tu solicitud.';

  let body;
  if (offersStatus === 'loading' && !current) {
    body = <PageState kind="loading" message="Cargando las clases…" />;
  } else if (offersStatus === 'error' || offersStatus === 'off') {
    body = <PageState kind="error" message="No pudimos cargar las clases. Inténtalo de nuevo." onRetry={reload} />;
  } else if (!member && !visitor) {
    body = <PageState kind="loading" message="Cargando tu sesión…" />;
  } else if (visitor && current) {
    body = (
      <div className="enroll__layout">
        <div className="enroll__card enroll__visitor">
          <h2 className="enroll__heading">Para inscribirte necesitas una cuenta</h2>
          <p className="enroll__text">
            Ingresa o crea una cuenta para enviar tu solicitud. Al volver, elige de nuevo.
          </p>
          <div className="enroll__actions">
            <Link className="enroll__button" to="/login" state={{ from: pathname + search }}>Ingresar</Link>
            <Link className="enroll__button enroll__button--ghost" to="/login?vista=registro" state={{ from: pathname + search }}>
              Crear una cuenta
            </Link>
          </div>
        </div>
        <aside className="enroll__aside" aria-labelledby="enroll-chosen">
          <h2 id="enroll-chosen" className="enroll__heading enroll__heading--sm">Lo que elegiste</h2>
          <Summary offer={current} />
        </aside>
      </div>
    );
  } else {
    body = (
      <div className="enroll__layout">
        <div className="enroll__main">
          <OfferPicker
            kind={kind}
            onKind={(next) => { setKind(next); setPickedId(null); setError(null); }}
            offers={list}
            current={current}
            onPick={(id) => { setPickedId(id); setError(null); }}
          />
          {current && <OfferDetail offer={current} isPackage={kind === 'package'} whatsapp={whatsapp} />}
        </div>
        {current && (
          <aside className="enroll__aside" aria-labelledby="enroll-summary">
            <h2 id="enroll-summary" className="enroll__heading enroll__heading--sm">Resumen</h2>
            <Summary offer={current} withClasses />
            <p className="enroll__note">
              El pago se hace fuera de la web. Tu solicitud queda pendiente hasta que la
              academia confirme tu pago.
            </p>
            {error && <p className="enroll__error" role="alert">{error}</p>}
            <Button variant="primary" onClick={send} disabled={sending}>Enviar solicitud</Button>
          </aside>
        )}
      </div>
    );
  }

  return (
    <Page title="Inscribirme" lead={lead} className="enroll">
      <Link className="enroll__back" to="/dances">
        <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6" /></svg>
        Todas las clases
      </Link>
      {body}
    </Page>
  );
}
