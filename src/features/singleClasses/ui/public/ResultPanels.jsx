/** What replaces the form: the class is full, gone, or the sign-up was sent. */
import PropTypes from 'prop-types';
import { useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';

import { COPY } from './singleClassCopy';

import './css/single-class.css';

export function FullPanel({ places }) {
  return (
    <div className="single-class__panel" role="status">
      <span className="single-class__chip single-class__chip--warn">{COPY.full.chip}</span>
      <h2 className="single-class__heading">{COPY.full.title}</h2>
      <p className="single-class__text">{COPY.full.text(places)}</p>
      <Link className="single-class__button" to="/schedules">{COPY.full.back}</Link>
    </div>
  );
}
FullPanel.propTypes = { places: PropTypes.number.isRequired };

export function GonePanel() {
  return (
    <div className="single-class__panel" role="status">
      <h2 className="single-class__heading">{COPY.gone.title}</h2>
      <p className="single-class__text">{COPY.gone.text}</p>
      <Link className="single-class__button" to="/schedules">{COPY.full.back}</Link>
    </div>
  );
}

export function SentPanel({
  offer, whatsapp, member,
}) {
  const heading = useRef(null);
  // The form that was sent is gone: keyboard and screen reader users land on the new screen.
  useEffect(() => { heading.current?.focus(); }, []);
  const { sent } = COPY;
  return (
    <div className="single-class__sent">
      <div className="single-class__panel" role="status">
        <span className="single-class__chip">{sent.chip}</span>
        <h2 className="single-class__heading" ref={heading} tabIndex={-1}>{sent.title}</h2>
        <p className="single-class__text">{sent.text(offer)}</p>
        <p className="single-class__text">{member ? sent.keepMember : sent.keep}</p>
      </div>
      <section className="single-class__how" aria-labelledby="single-class-how">
        <h2 id="single-class-how" className="single-class__heading">{sent.howTitle}</h2>
        <p className="single-class__strong">{sent.amount(offer.price)}</p>
        <ol>
          <li>
            <span className="single-class__strong">{sent.step1}</span>
            <span className="single-class__text">{sent.step1Text}</span>
          </li>
          <li>
            <span className="single-class__strong">{sent.step2}</span>
            <span className="single-class__text">
              {whatsapp.link
                ? <a className="auth-consent__link" href={whatsapp.link}>{`WhatsApp${whatsapp.number ? ` ${whatsapp.number}` : ''}`}</a>
                : 'WhatsApp'}
            </span>
          </li>
          <li>
            <span className="single-class__strong">{sent.step3}</span>
            <span className="single-class__text">{sent.step3Text}</span>
          </li>
        </ol>
      </section>
      <Link className="single-class__back-link" to="/schedules">{sent.backLink}</Link>
    </div>
  );
}
SentPanel.propTypes = {
  offer: PropTypes.shape({
    name: PropTypes.string.isRequired,
    date: PropTypes.string.isRequired,
    start: PropTypes.string.isRequired,
    end: PropTypes.string.isRequired,
    price: PropTypes.number.isRequired,
  }).isRequired,
  whatsapp: PropTypes.shape({ link: PropTypes.string, number: PropTypes.string }).isRequired,
  member: PropTypes.bool.isRequired,
};
