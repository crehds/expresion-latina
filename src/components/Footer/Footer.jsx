import { Link } from 'react-router-dom';

import { useContent } from '../../features/catalog/composition/ContentProvider';

import './css/footer.css';

/*
 * The footer every page ends on.
 *
 * It used to be two social icons on a black bar. On a phone that is the last
 * thing a visitor sees on a page that often has room to spare below the
 * content, and it answered none of the questions someone reaches the bottom
 * of a dance academy's site still holding: where is it, and how do I write to
 * them. Those are here now, as links a thumb can act on rather than text to
 * copy out by hand.
 *
 * Every field but the name may be empty in the database, so each one is checked
 * before it is rendered; a studio with no WhatsApp loses that line, not the
 * footer. While the content loads, or when it cannot be read, the legal links
 * are what is left.
 */
export default function Footer() {
  const { studio = {}, whatsappLink } = useContent();
  const { address, city, country } = studio;
  const place = [address, city, country].filter(Boolean).join(', ');
  const mapsUrl = place
    ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`
    : null;

  const { facebook, instagram } = studio.social ?? {};
  const hasContact = Boolean(whatsappLink || studio.email);

  return (
    <footer className="footer">
      <div className="footer__inner">
        {studio.name && (
          <div className="footer__block footer__block--wide">
            <p className="footer__name">{studio.name}</p>
            {mapsUrl && (
              <a className="footer__link" href={mapsUrl} target="_blank" rel="noreferrer">
                <svg
                  aria-hidden="true"
                  width="18"
                  height="18"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <path d="M12 21s7-6.2 7-11.5A7 7 0 0 0 5 9.5C5 14.8 12 21 12 21z" />
                  <path d="M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z" />
                </svg>
                {place}
              </a>
            )}
          </div>
        )}

        {hasContact && (
          <div className="footer__block">
            <p className="footer__heading">Escríbenos</p>
            {whatsappLink && (
              <a className="footer__link" href={whatsappLink} target="_blank" rel="noreferrer">
                <i className="icon-whatsapp footer__icon" aria-hidden="true" />
                {`WhatsApp: ${studio.whatsapp}`}
              </a>
            )}
            {studio.email && (
              <a className="footer__link" href={`mailto:${studio.email}`}>
                <i className="icon-envelope footer__icon" aria-hidden="true" />
                {studio.email}
              </a>
            )}
          </div>
        )}

        <div className="footer__block">
          <p className="footer__heading">Legal</p>
          <Link className="footer__link" to="/terms">Términos y condiciones</Link>
          <Link className="footer__link" to="/privacy">Aviso de privacidad</Link>
        </div>

        {(facebook || instagram) && (
          <div className="footer__block">
            <p className="footer__heading">Síguenos</p>
            {facebook && (
              <a className="footer__link" href={facebook} target="_blank" rel="noopener noreferrer">
                Facebook
              </a>
            )}
            {instagram && (
              <a className="footer__link" href={instagram} target="_blank" rel="noopener noreferrer">
                Instagram
              </a>
            )}
          </div>
        )}
      </div>
    </footer>
  );
}
