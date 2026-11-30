import { useId } from 'react';
import PropTypes from 'prop-types';

import './css/card.css';

/**
 * A bordered section (a region named by its level 3 `title`) with its content and
 * an optional `footer` of actions set apart below it, so they read as acting on
 * this card only. Wrap it in a <form> to make the footer's submit save the card.
 */
export default function Card({ title, footer = undefined, children = undefined }) {
  const titleId = useId();
  return (
    <section className="card" aria-labelledby={titleId}>
      <h3 className="heading-xs card__title" id={titleId}>{title}</h3>
      {children}
      {footer && <footer className="card__footer">{footer}</footer>}
    </section>
  );
}

Card.propTypes = {
  title: PropTypes.string.isRequired,
  footer: PropTypes.node,
  children: PropTypes.node,
};
