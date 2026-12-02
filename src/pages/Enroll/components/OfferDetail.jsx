import PropTypes from 'prop-types';

import { formatSoles } from '../../../features/subscriptions/ui/subscriptionsCopy';

const plural = (n) => `${n} ${n === 1 ? 'clase' : 'clases'}`;

/** A WhatsApp mention: a link when the academy has the number, plain words otherwise. */
export function WhatsApp({ whatsapp }) {
  return whatsapp.link
    ? <a className="enroll__link" href={whatsapp.link}>{`WhatsApp${whatsapp.number ? ` ${whatsapp.number}` : ''}`}</a>
    : 'WhatsApp';
}

const whatsappShape = PropTypes.shape({ link: PropTypes.string, number: PropTypes.string });
WhatsApp.propTypes = { whatsapp: whatsappShape.isRequired };

/** Step 2: the full cycle, its classes and price, and what to do for fewer classes. */
export default function OfferDetail({ offer, isPackage, whatsapp }) {
  const parts = offer.parts ?? [offer];
  const total = (offer.classes ?? []).length;
  return (
    <section className="enroll__step" aria-labelledby="enroll-cycle">
      <h2 id="enroll-cycle" className="heading-xs enroll__legend">2. Ciclo completo</h2>
      {offer.started && (
        <p className="text-md enroll__notice">
          Este ciclo ya empezó: escríbenos por
          {' '}
          <WhatsApp whatsapp={whatsapp} />
          {' '}
          para sumarte a las clases que quedan. Mientras tanto, puedes inscribirte en el siguiente
          ciclo completo.
        </p>
      )}
      <div className="enroll__cycle">
        <p className="enroll__cycle-title">{`Ciclo de ${offer.cycleLabel}`}</p>
        <p className="text-sm enroll__muted">{isPackage ? `${plural(total)} en total` : plural(total)}</p>
        <p className="enroll__cycle-price">{formatSoles(offer.price)}</p>
      </div>
      {parts.map((part) => (
        <div key={part.name} className="enroll__dates">
          <p className="enroll__dates-title">{`Fechas de ${part.name} (${plural(part.classes.length)})`}</p>
          <p className="text-sm enroll__muted">{part.datesText}</p>
          {part.skipped.map((line) => <p key={line} className="text-sm enroll__muted">{line}</p>)}
        </div>
      ))}
      <p className="text-sm enroll__muted">Las clases son en los días que toca cada curso.</p>
      <p className="text-sm enroll__muted">
        ¿Quieres menos clases? Escríbenos por
        {' '}
        <WhatsApp whatsapp={whatsapp} />
        {' '}
        y lo acordamos.
      </p>
    </section>
  );
}

OfferDetail.propTypes = {
  offer: PropTypes.shape({
    name: PropTypes.string.isRequired,
    price: PropTypes.number.isRequired,
    cycleLabel: PropTypes.string.isRequired,
    started: PropTypes.bool.isRequired,
    classes: PropTypes.arrayOf(PropTypes.shape({ date: PropTypes.string })),
    parts: PropTypes.arrayOf(PropTypes.shape({ name: PropTypes.string })),
  }).isRequired,
  isPackage: PropTypes.bool.isRequired,
  whatsapp: whatsappShape.isRequired,
};
