import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';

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

function Summary({ offer }) {
  return (
    <dl className="enroll__summary">
      <div>
        <dt>Inscripción</dt>
        <dd>{offer.name}</dd>
      </div>
      <div>
        <dt>Plan</dt>
        <dd>{`Ciclo completo de ${offer.cycleLabel}`}</dd>
      </div>
      <div>
        <dt>Precio</dt>
        <dd>{formatSoles(offer.price)}</dd>
      </div>
    </dl>
  );
}

function Sent({ offer, whatsapp }) {
  return (
    <Page title="Solicitud enviada" lead="Falta un paso: el pago. Aquí tienes cómo hacerlo." className="enroll">
      <section className="enroll__step" aria-labelledby="enroll-received">
        <h2 id="enroll-received" className="heading-xs enroll__legend">Recibimos tu solicitud</h2>
        <p className="text-md">
          {`Tu inscripción en ${offer.name} (Ciclo completo de ${offer.cycleLabel}, ${formatSoles(offer.price)}) está pendiente. Todavía no tienes un lugar en la lista de la clase: lo tendrás cuando la academia confirme tu pago.`}
        </p>
        <p className="text-md">La academia confirmará tu inscripción cuando registre tu pago.</p>
      </section>
      <section className="enroll__step" aria-labelledby="enroll-how">
        <h2 id="enroll-how" className="heading-xs enroll__legend">Cómo pagar</h2>
        <p className="text-md">{`Monto: ${formatSoles(offer.price)}`}</p>
        <ol className="enroll__how">
          <li>Paga por QR o por transferencia, o en efectivo en la academia.</li>
          <li>
            Envía el comprobante por
            {' '}
            <WhatsApp whatsapp={whatsapp} />
            .
          </li>
          <li>
            La academia confirma tu pago. El estado pasa de «Pendiente» a «Confirmada» y lo ves
            en Mi cuenta.
          </li>
        </ol>
      </section>
      <section className="enroll__step" aria-labelledby="enroll-request">
        <h2 id="enroll-request" className="heading-xs enroll__legend">Tu solicitud</h2>
        <Summary offer={offer} />
        <p className="text-sm enroll__muted">Estado: Pendiente</p>
        <p className="text-sm enroll__muted">
          Mientras esté pendiente, puedes anular tu solicitud desde Mi cuenta.
        </p>
        <Link className="enroll__link-button" to="/account">Ir a Mi cuenta</Link>
      </section>
    </Page>
  );
}

const offerShape = PropTypes.shape({
  name: PropTypes.string.isRequired,
  cycleLabel: PropTypes.string.isRequired,
  price: PropTypes.number.isRequired,
});
Summary.propTypes = { offer: offerShape.isRequired };
Sent.propTypes = {
  offer: offerShape.isRequired,
  whatsapp: PropTypes.shape({ link: PropTypes.string, number: PropTypes.string }).isRequired,
};

/**
 * The public enrollment (odd/tasks/business-model-d3-people S7). The web offers the full cycle of
 * a course or a package, never a part of it; `?course=<id>` or `?package=<id>` preselects. A
 * member sends the request (pending until the academy confirms the payment); a visitor is asked
 * to sign in and the choice stays in the address.
 */
export default function Enroll() {
  const session = useSession();
  const { start, status } = session;
  const [params] = useSearchParams();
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
          <aside className="enroll__aside">
            <h2 className="heading-xs enroll__legend">{member ? 'Resumen' : 'Lo que elegiste'}</h2>
            <Summary offer={current} />
            {member ? (
              <>
                <p className="text-sm enroll__muted">
                  El pago se hace fuera de la web. Tu solicitud queda pendiente hasta que la
                  academia confirme tu pago.
                </p>
                {error && <p className="text-md enroll__error" role="alert">{error}</p>}
                <Button variant="primary" onClick={send} disabled={sending}>Enviar solicitud</Button>
              </>
            ) : (
              <div className="enroll__visitor">
                <h3 className="heading-xs">Para inscribirte necesitas una cuenta</h3>
                <p className="text-sm enroll__muted">
                  Ingresa o crea una cuenta para enviar tu solicitud. Lo que elegiste se queda aquí.
                </p>
                <Link className="enroll__link-button" to="/login">Ingresar</Link>
                <Link className="enroll__link-button" to="/login">Crear una cuenta</Link>
              </div>
            )}
          </aside>
        )}
      </div>
    );
  }

  return <Page title="Inscribirme" lead={lead} className="enroll">{body}</Page>;
}
