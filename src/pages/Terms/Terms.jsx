import { Page } from '../../components';

import '../Privacy/css/privacy.css';
import './css/terms.css';

// The academy's draft (mockup Publico-Terminos); it replaces what is in brackets before publishing.
const SECTIONS = [
  ['inscripciones', 'Inscripciones y pagos', [
    'Una inscripción queda pendiente hasta que la academia registra tu pago. El pago se hace fuera de la web, por QR, transferencia o en efectivo en la academia.',
    '[Texto de la academia: plazos de pago y qué pasa si no pagas.]',
  ]],
  ['sueltas', 'Clases sueltas', [
    'Una clase suelta es una sola clase, con su fecha, hora, profesor y precio. Puedes inscribirte sin crear una cuenta.',
    'Cada clase tiene un número de lugares. Las inscripciones pendientes y las confirmadas ocupan un lugar. Una inscripción rechazada o vencida lo libera.',
    '[Texto de la academia: llegada tarde, qué llevar y reglas de la clase.]',
  ]],
  ['devoluciones', 'Política de devoluciones', [
    '[Texto de la academia: cuándo se devuelve el pago de una clase suelta, de un curso o de un paquete, y cómo se pide.]',
  ]],
  ['cambios', 'Cambios en las clases', [
    '[Texto de la academia: qué pasa si una clase se cancela o se cambia de fecha, hora o profesor.]',
  ]],
  ['contacto', 'Contacto', [
    'Escríbenos por WhatsApp al [número] o a [correo de la academia].',
  ]],
];

/** The terms and conditions: a static draft the academy rewrites (Spec S5). */
export default function Terms() {
  return (
    <Page title="Términos y condiciones" lead="Versión: borrador sin fecha" className="privacy">
      <div className="terms__draft" role="note">
        <svg className="terms__draft-icon" aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z" />
          <path d="M12 9v4M12 17h.01" />
        </svg>
        <div>
          <p className="terms__draft-title">Borrador: la academia escribe este texto</p>
          <p className="terms__draft-text">Lo que ves entre corchetes lo reemplaza la academia antes de publicar.</p>
        </div>
      </div>
      <div className="privacy__layout">
        <nav className="privacy__index" aria-label="En estos términos">
          <p className="privacy__index-title">En estos términos</p>
          <ul className="privacy__index-list">
            {SECTIONS.map(([id, title]) => (
              <li key={id}><a className="text-sm privacy__index-link" href={`#terms-${id}`}>{title}</a></li>
            ))}
          </ul>
        </nav>
        <div className="privacy__body">
          {SECTIONS.map(([id, title, paragraphs]) => (
            <section key={id} className="privacy__section" aria-labelledby={`terms-${id}`}>
              <h2 className="heading-sm privacy__heading" id={`terms-${id}`}>{title}</h2>
              {paragraphs.map((text) => <p key={text} className="text-md privacy__text">{text}</p>)}
            </section>
          ))}
        </div>
      </div>
    </Page>
  );
}
