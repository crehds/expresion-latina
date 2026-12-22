import PropTypes from 'prop-types';

import { useContent } from '../../../features/catalog/composition/ContentProvider';

import '../css/info.css';

function Row({ label, children }) {
  return (
    <li className="info__detail">
      <span className="info__label">{label}</span>
      {children}
    </li>
  );
}

Row.propTypes = {
  label: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
};

/**
 * The account a profile link points at, as the network writes it: "academia.peru". None for a
 * link without one, such as Facebook's /profile.php?id=… and /people/….
 */
const accountOf = (url) => /^\/(?!profile\.php)([^/]+)\/?$/.exec(new URL(url).pathname)?.[1];

function Info() {
  const {
    studio: {
      address, email, social, whatsapp,
    }, whatsappLink,
  } = useContent();

  return (
    <section className="info" aria-labelledby="contact-info">
      <h2 className="heading-sm info__title" id="contact-info">Info</h2>
      <ul className="info__menu">
        {whatsappLink && (
          /*
           * Gated on the link, not on the raw cell: a cell can be non-empty and
           * still carry no number, and that rendered an anchor with no href.
           */
          <Row label="WhatsApp">
            <a className="text-md info__link" href={whatsappLink} target="_blank" rel="noreferrer">
              {whatsapp}
            </a>
          </Row>
        )}
        {email && (
          <Row label="Correo">
            <a className="text-md info__link" href={`mailto:${email}`}>{email}</a>
          </Row>
        )}
        {address && (
          <Row label="Dirección"><p className="text-md">{address}</p></Row>
        )}
        {social?.instagram && (
          <Row label="Instagram">
            <a className="text-md info__link" href={social.instagram} target="_blank" rel="noreferrer">
              {accountOf(social.instagram) || 'Instagram'}
            </a>
          </Row>
        )}
        {social?.facebook && (
          <Row label="Facebook">
            <a className="text-md info__link" href={social.facebook} target="_blank" rel="noreferrer">
              {accountOf(social.facebook) || 'Facebook'}
            </a>
          </Row>
        )}
      </ul>
      {whatsappLink && (
        <a
          className="button button--primary button--md info__cta"
          href={whatsappLink}
          target="_blank"
          rel="noreferrer"
        >
          Escribir por WhatsApp
        </a>
      )}
    </section>
  );
}

export default Info;
