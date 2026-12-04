import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { useSession } from '../../../features/accounts/composition/SessionProvider';

import '../css/visitor-notice.css';

// The same statuses the header offers "Ingresar" for: a session that is loading, a signed-in
// member and a backend that is off (nobody to sign in) all see nothing here.
const VISITOR_STATUSES = ['idle', 'signed-out', 'error'];

/**
 * What the schedule tells a visitor about attendance: it is for members, so enroll first, or
 * sign in if you already are one. Hidden from anyone signed in.
 */
function VisitorNotice({ whatsappLink = null }) {
  const { status } = useSession();
  if (!VISITOR_STATUSES.includes(status)) return null;

  return (
    <aside className="visitor-notice" aria-labelledby="visitor-notice-title">
      <div className="visitor-notice__text">
        <h2 id="visitor-notice-title" className="visitor-notice__title">
          Necesitas una membresía activa
        </h2>
        <p className="visitor-notice__lead">
          Para confirmar tu asistencia, primero matricúlate. Escríbenos por WhatsApp.
        </p>
        <Link className="visitor-notice__login" to="/login">
          ¿Ya eres miembro? Ingresa para confirmar tu asistencia
        </Link>
      </div>
      {whatsappLink && (
        <a className="visitor-notice__whatsapp" href={whatsappLink}>
          Escríbenos por WhatsApp
        </a>
      )}
    </aside>
  );
}

VisitorNotice.propTypes = { whatsappLink: PropTypes.string };

export default VisitorNotice;
