import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { Page } from '../../components';
import { CURRENT_NOTICE_VERSION } from '../../features/accounts/domain/noticeVersion';
import { CONTACT, CONTROLLER } from '../../features/accounts/domain/privacyContacts';
import {
  ATTENDANCE_CONFIRMATION_DAYS,
  DORMANT_ACCOUNT_YEARS,
  DORMANT_PERSON_YEARS,
  PENDING_CONSENT_DELETED_WITHIN_HOURS,
  UNCONFIRMED_EMAIL_DAYS,
} from '../../features/accounts/domain/retentionTerms';

import './css/privacy.css';

// A figure with its unit in the right number: "1 hora", "24 horas".
const amount = (count, one, many) => `${count} ${count === 1 ? one : many}`;

// Closes a sentence that ends with a contact value, without doubling a period
// the value already ends with ("Expresión Latina S.A.C.").
const sentence = (text) => (text.endsWith('.') ? text : `${text}.`);

const DATA_KEPT = [
  'Tu correo y tu contraseña. De la contraseña, Supabase guarda solo una versión protegida (un hash), no la contraseña tal cual.',
  'Tu nombre completo.',
  'Tu teléfono, si lo agregas, y tu DNI, si se lo das a la academia.',
  'El registro de tu consentimiento: la versión de este aviso que aceptaste y la fecha.',
  'Si aceptas recibir novedades y promociones: la fecha, quién lo registró (tú o la academia) y la fecha en que lo retiras, si lo haces.',
  'Si ingresas con Google, la identidad de tu cuenta de Google (por ejemplo, tu correo y tu nombre).',
  'Los periodos pagados que la academia registra en tu cuenta.',
  'Tus inscripciones a cursos y paquetes: el ciclo, las clases que incluyen, el monto acordado y su estado.',
  'Los pagos de tus inscripciones: monto, medio de pago y fecha.',
  'Tus faltas a clase y tus recuperaciones, que registra la academia.',
  'Tus confirmaciones de asistencia a clases.',
  'Las fechas de tus ingresos y de la renovación de tu sesión, para saber si tu cuenta sigue en uso.',
];

// What the academy keeps of someone it registers itself, without an account.
const PERSON_DATA_KEPT = [
  'Tu nombre y apellido.',
  'Si los das, tu teléfono, tu DNI y tu correo.',
  'Tus inscripciones y sus pagos.',
  'Tus faltas a clase y tus recuperaciones, que registra la academia.',
  'Si aceptas recibir novedades y promociones, la fecha en que la academia lo registró y, si lo retiras, la fecha del retiro.',
  'La fecha en que se registró o cambió tu información.',
  'Si luego creas una cuenta con el mismo correo, la academia puede unir ese registro a tu cuenta, después de revisarlo.',
];

// What a sign-up to a single class without an account keeps (version 2026-12-04).
const GUEST_SIGNUP_DATA_KEPT = [
  'Tu nombre y apellido.',
  'Tu WhatsApp o tu correo (al menos uno).',
  'Si marcas la casilla, tu elección de recibir novedades y promociones, con su fecha.',
  'La versión de este aviso y de los términos y condiciones que aceptaste, y la fecha en que los aceptaste.',
  'Tu inscripción a la clase y su pago.',
];

const PURPOSES = [
  'Administrar tu cuenta.',
  'Registrar tus inscripciones, tus pagos y el estado de tu membresía.',
  'Saber cuántas personas asisten a cada clase.',
  'Registrar tus faltas y tus recuperaciones en las clases de tus cursos.',
  'Registrar tu inscripción a una clase suelta sin cuenta y reservar tu lugar.',
  'Comprobar, con Cloudflare Turnstile, que quien envía el formulario de una clase suelta es una persona y no un programa automático.',
  'Enviarte novedades y promociones de la academia por WhatsApp o correo, solo si lo aceptaste. Puedes retirar ese permiso cuando quieras.',
];

const WHO_SEES = [
  'Tú ves tus propios datos.',
  'Los administradores de la academia ven el directorio de personas, con y sin cuenta (nombre, correo, teléfono y DNI), las inscripciones y sus pagos, las faltas y recuperaciones, los periodos pagados, el registro de consentimiento y las listas de asistentes de cada clase.',
  'Los profesores de la academia ven solo los nombres de los alumnos de sus clases y su asistencia. No ven tu correo, tu teléfono ni tu DNI.',
  'Ninguna otra persona que use el sitio puede verlos.',
];

const WHERE_KEPT = [
  'Los datos de tu cuenta se guardan en servidores de Supabase ubicados en Virginia del Norte (Estados Unidos).',
  'El sitio web se publica en Vercel.',
  'Si ingresas con Google, Google verifica tu identidad.',
  'El formulario de una clase suelta usa Cloudflare Turnstile. Cloudflare comprueba que quien lo envía es una persona. Para eso, Cloudflare procesa datos técnicos de tu dispositivo.',
  'Los correos de tu cuenta, como el de confirmación o el de cambio de contraseña, se envían mediante un servicio de envío de correo electrónico.',
];

// The figures come from the retention terms, which a test ties to the database.
const RETENTION = [
  `Si no se registra tu consentimiento, la cuenta se elimina en un plazo máximo de ${amount(PENDING_CONSENT_DELETED_WITHIN_HOURS, 'hora', 'horas')} desde su creación.`,
  `Si no confirmas tu correo, la cuenta se elimina después de ${amount(UNCONFIRMED_EMAIL_DAYS, 'día', 'días')}.`,
  `Después de ${amount(DORMANT_ACCOUNT_YEARS, 'año', 'años')} sin que ingreses, renueves tu sesión ni tengas pagos, inscripciones ni asistencia registrados, eliminamos la cuenta. Si tu cuenta está vinculada a un profesor de la academia, no se elimina por inactividad mientras siga vinculada.`,
  `Si la academia te registró sin cuenta, eliminamos tus datos después de ${amount(DORMANT_PERSON_YEARS, 'año', 'años')} sin inscripciones, pagos, asistencia ni cambios en tus datos.`,
  `Las confirmaciones de asistencia se eliminan ${amount(ATTENDANCE_CONFIRMATION_DAYS, 'día', 'días')} después de la fecha de la clase.`,
  'Si eliminas tu cuenta, se borra de inmediato junto con tus periodos pagados y tus confirmaciones de asistencia.',
  'Tus inscripciones, sus pagos y su asistencia no se borran: quedan sin tu nombre ni ningún otro dato tuyo. Lo mismo pasa cuando se elimina a una persona registrada sin cuenta.',
];

// The index links to these ids, so they stay fixed when a title is reworded.
const SECTIONS = [
  ['responsable', 'Quién es responsable'],
  ['datos', 'Qué datos guardamos'],
  ['usos', 'Para qué los usamos'],
  ['acceso', 'Quién puede verlos'],
  ['ubicacion', 'Dónde se guardan'],
  ['conservacion', 'Cuánto tiempo los conservamos'],
  ['derechos', 'Tus derechos'],
  ['cambios', 'Cambios en este aviso'],
];
const TITLES = Object.fromEntries(SECTIONS.map(([id, title]) => [id, title]));

function Section({ id, children }) {
  return (
    <section className="privacy__section" aria-labelledby={`privacy-${id}`}>
      <h2 className="heading-sm privacy__heading" id={`privacy-${id}`}>{TITLES[id]}</h2>
      {children}
    </section>
  );
}

Section.propTypes = {
  id: PropTypes.string.isRequired,
  children: PropTypes.node.isRequired,
};

function Paragraph({ children }) {
  return <p className="text-md privacy__text">{children}</p>;
}

Paragraph.propTypes = {
  children: PropTypes.string.isRequired,
};

function Bullets({ items }) {
  return (
    <ul className="text-md privacy__list">
      {items.map((item) => <li key={item}>{item}</li>)}
    </ul>
  );
}

Bullets.propTypes = {
  items: PropTypes.arrayOf(PropTypes.string).isRequired,
};

/**
 * The privacy notice (Design: D5, D10; Spec: Consent Record).
 *
 * It is public within the feature and static: it calls no backend and does not
 * start the session, so it reads the same for a visitor, for a member and for
 * an account whose consent is still pending (the consent gate lets this route
 * through). The consent checkbox and the consent screen link here. Its version
 * is the one a member accepts, and every retention figure it states comes from
 * the retention terms, which a test ties to the database.
 */
export default function Privacy() {
  return (
    <Page title="Aviso de privacidad" lead={`Versión ${CURRENT_NOTICE_VERSION}`} className="privacy">
      <div className="privacy__layout">
        <nav className="privacy__index" aria-label="En este aviso">
          <p className="privacy__index-title">En este aviso</p>
          <ul className="privacy__index-list">
            {SECTIONS.map(([id, title]) => (
              <li key={id}><a className="text-sm privacy__index-link" href={`#privacy-${id}`}>{title}</a></li>
            ))}
          </ul>
        </nav>
        <div className="privacy__body">
          <Section id="responsable">
            <Paragraph>{sentence(`Responsable de tus datos: ${CONTROLLER}`)}</Paragraph>
            <Paragraph>{sentence(`Contacto: ${CONTACT}`)}</Paragraph>
          </Section>

          <Section id="datos">
            <Paragraph>Cuando creas una cuenta y la usas, guardamos:</Paragraph>
            <Bullets items={DATA_KEPT} />
            <Paragraph>
              La academia también puede registrarte sin cuenta, por ejemplo si te inscribes en
              persona. Entonces guarda:
            </Paragraph>
            <Bullets items={PERSON_DATA_KEPT} />
            <Paragraph>
              Si te inscribes a una clase suelta sin crear una cuenta, la academia guarda:
            </Paragraph>
            <Bullets items={GUEST_SIGNUP_DATA_KEPT} />
            <Paragraph>
              {`Esos datos se conservan con la misma regla que a una persona registrada sin cuenta: ${amount(DORMANT_PERSON_YEARS, 'año', 'años')} sin inscripciones, pagos, asistencia ni cambios en tus datos.`}
            </Paragraph>
          </Section>

          <Section id="usos">
            <Paragraph>Usamos tus datos para:</Paragraph>
            <Bullets items={PURPOSES} />
          </Section>

          <Section id="acceso">
            <Bullets items={WHO_SEES} />
          </Section>

          <Section id="ubicacion">
            <Bullets items={WHERE_KEPT} />
          </Section>

          <Section id="conservacion">
            <Bullets items={RETENTION} />
          </Section>

          <Section id="derechos">
            <Paragraph>{sentence(`Tienes derecho de acceso, rectificación, cancelación y oposición sobre tus datos. Para ejercerlos, escribe a ${CONTACT}`)}</Paragraph>
            <Paragraph>
              También puedes eliminar tu cuenta cuando quieras desde «Mi cuenta».
            </Paragraph>
            <Link className="privacy__account-link" to="/account">Ir a Mi cuenta</Link>
          </Section>

          <Section id="cambios">
            <Paragraph>
              Si cambiamos este aviso, te pediremos que lo aceptes de nuevo cuando ingreses.
              Si no lo aceptas, eliminaremos tu cuenta.
            </Paragraph>
          </Section>
        </div>
      </div>
    </Page>
  );
}
