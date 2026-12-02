import PropTypes from 'prop-types';

import { formatSoles } from '../../../features/subscriptions/ui/subscriptionsCopy';

const offerShape = PropTypes.shape({
  id: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  price: PropTypes.number.isRequired,
  cycleLabel: PropTypes.string.isRequired,
});

/** Step 1: a course or a package, then which one. Radios: the choice is one stop on a keyboard. */
export default function OfferPicker({
  kind, onKind, offers, current = undefined, onPick,
}) {
  return (
    <fieldset className="enroll__step enroll__picker">
      <legend className="enroll__heading">1. ¿Qué quieres tomar?</legend>
      <div className="enroll__kinds">
        {[['course', 'Un curso'], ['package', 'Un paquete']].map(([value, label]) => (
          <label key={value} className="enroll__kind" htmlFor={`enroll-kind-${value}`}>
            <input
              id={`enroll-kind-${value}`}
              type="radio"
              name="kind"
              checked={kind === value}
              onChange={() => onKind(value)}
            />
            <span>{label}</span>
          </label>
        ))}
      </div>
      {offers.length === 0 && (
        <p className="enroll__text">
          Por ahora no hay
          {' '}
          {kind === 'course' ? 'cursos' : 'paquetes'}
          {' '}
          abiertos para inscribirse.
        </p>
      )}
      <ul className="enroll__options" aria-label="Curso o paquete">
        {offers.map((offer) => (
          <li key={offer.id}>
            <label
              className={`enroll__option${current?.id === offer.id ? ' enroll__option--on' : ''}`}
              htmlFor={`enroll-offer-${offer.id}`}
            >
              <input
                id={`enroll-offer-${offer.id}`}
                type="radio"
                name="offer"
                checked={current?.id === offer.id}
                onChange={() => onPick(offer.id)}
              />
              <span className="enroll__dot" aria-hidden="true" />
              <span className="enroll__option-text">
                <span className="enroll__option-name">{offer.name}</span>
                <span className="enroll__small">{offer.when ?? 'Los cursos del paquete, ciclo completo'}</span>
                <span className="enroll__small">{`Ciclo de ${offer.cycleLabel}`}</span>
              </span>
              <span className="enroll__option-price">{formatSoles(offer.price)}</span>
            </label>
          </li>
        ))}
      </ul>
    </fieldset>
  );
}

OfferPicker.propTypes = {
  kind: PropTypes.oneOf(['course', 'package']).isRequired,
  onKind: PropTypes.func.isRequired,
  offers: PropTypes.arrayOf(offerShape).isRequired,
  current: offerShape,
  onPick: PropTypes.func.isRequired,
};
