import PropTypes from 'prop-types';

import { useSession } from '../../../features/accounts/composition/SessionProvider';

import '../css/sign-up-notice.css';

// A single class has its own sign-up form, so neither version sends it to WhatsApp (owner, L33).
const SINGLE_CLASS_LINE = 'Para una clase suelta no hace falta: inscríbete desde su tarjeta, en «Ver y inscribirme».';

// The owner's copy (odd/tasks/business-model-d5-single-classes L33, L34). A session that is
// loading and a backend that is off see nothing.
const VERSIONS = {
  visitor: {
    title: '¿Quieres inscribirte?',
    lead: 'Para inscribirte en un curso, escríbenos por WhatsApp.',
  },
  account: {
    title: '¿Quieres sumar algo más?',
    lead: 'Para inscribirte en algo que no incluye lo que ya pagaste, escríbenos por WhatsApp.',
  },
};
const VERSION_OF = {
  idle: 'visitor', 'signed-out': 'visitor', error: 'visitor', 'signed-in': 'account',
};

/**
 * What the schedule tells everyone, above the week, about signing up: a visitor writes on
 * WhatsApp for a course, a person with an account for anything beyond what they paid, and a
 * single class needs no message at all.
 */
function SignUpNotice({ whatsappLink = null }) {
  const { status } = useSession();
  const version = VERSIONS[VERSION_OF[status]];
  if (!version) return null;

  return (
    <aside className="sign-up-notice" aria-labelledby="sign-up-notice-title">
      <div className="sign-up-notice__text">
        <h2 id="sign-up-notice-title" className="sign-up-notice__title">{version.title}</h2>
        <p className="sign-up-notice__lead">{`${version.lead} ${SINGLE_CLASS_LINE}`}</p>
      </div>
      {whatsappLink && (
        <a className="sign-up-notice__whatsapp" href={whatsappLink}>
          Escríbenos por WhatsApp
        </a>
      )}
    </aside>
  );
}

SignUpNotice.propTypes = { whatsappLink: PropTypes.string };

export default SignUpNotice;
