/**
 * The words of the public single-class page and of its card in the schedule. Taken from the
 * approved mockups (Publico-ClaseSuelta, Publico-Horario); the ones marked NEW have no mockup.
 */
import { formatSoles } from '../../../subscriptions/ui/subscriptionsCopy';

export { formatSoles };

const capitalize = (text) => text.charAt(0).toUpperCase() + text.slice(1);

// A calendar day is built at UTC midnight and written in UTC, as shared/dateOnly.js does.
const PARTS = new Intl.DateTimeFormat('es-PE', {
  weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
});

function dateParts(isoDate) {
  const [year, month, day] = isoDate.split('-').map(Number);
  return Object.fromEntries(PARTS.formatToParts(new Date(Date.UTC(year, month - 1, day)))
    .map(({ type, value }) => [type, value]));
}

/** 'Sábado 12 de diciembre de 2026' */
export function longDay(isoDate) {
  const p = dateParts(isoDate);
  return capitalize(`${p.weekday} ${p.day} de ${p.month} de ${p.year}`);
}

/** 'sábado 12 de diciembre' */
export function dayAndMonth(isoDate) {
  const p = dateParts(isoDate);
  return `${p.weekday} ${p.day} de ${p.month}`;
}

/** 'Sáb 12 de diciembre' */
export function shortDay(isoDate) {
  const p = dateParts(isoDate);
  return `${capitalize(p.weekday.slice(0, 3))} ${p.day} de ${p.month}`;
}

export const hours = (offer) => `${offer.start} a ${offer.end}`;

/** 'Quedan 2 lugares', 'Queda 1 lugar', 'Clase llena'. */
export function placesLeftText(placesLeft) {
  if (placesLeft <= 0) return 'Clase llena';
  return placesLeft === 1 ? 'Queda 1 lugar' : `Quedan ${placesLeft} lugares`;
}

/** The accessible name of the schedule card. */
export const cardLabel = (offer) => `Clase suelta: ${offer.name}, ${dayAndMonth(offer.date)}, `
  + `${hours(offer)}. ${placesLeftText(offer.placesLeft)}.`;

export const COPY = {
  back: 'Horarios',
  tag: 'Clase suelta',
  lead: 'Clase suelta · una sola clase, sin cuenta. Llena el formulario y paga fuera de la web.',
  leadSent: 'Falta un paso: el pago. Aquí tienes cómo hacerlo.',
  leadFull: (offer) => `Clase suelta · ${longDay(offer.date)} · ${hours(offer)}`,
  asideLabel: 'La clase',
  guestTitle: 'Inscríbete sin cuenta',
  memberTitle: 'Inscribirme',
  formLabel: 'Inscripción a la clase suelta',
  firstName: 'Nombre',
  lastName: 'Apellido',
  contactLegend: 'Cómo te escribimos',
  contactHint: 'Escribe al menos uno: WhatsApp o correo. Puedes poner los dos.',
  phone: 'WhatsApp',
  phoneHint: 'Con el código del país si no es Perú, por ejemplo +51 999 888 777.',
  email: 'Correo',
  termsBefore: 'Acepto los',
  termsLink: 'términos y condiciones',
  privacyBefore: 'Acepto el',
  privacyLink: 'aviso de privacidad',
  marketing: 'Quiero recibir novedades y promociones de la academia por WhatsApp o correo.',
  marketingHint: 'Es opcional. Puedes retirarla cuando quieras.',
  verification: 'Verificación',
  verificationLabel: 'Verificación de Cloudflare',
  submit: 'Inscribirme',
  sending: 'Enviando…',
  payNote: 'El pago se hace fuera de la web. Tu inscripción queda pendiente hasta que la academia confirme tu pago.',
  errors: {
    firstName: 'Escribe tu nombre.',
    lastName: 'Escribe tu apellido.',
    contact: 'Escribe un WhatsApp o un correo.',
    email: 'Escribe un correo válido, por ejemplo nombre@correo.com.',
    terms: 'Acepta los términos y condiciones para inscribirte.',
    privacy: 'Acepta el aviso de privacidad para inscribirte.',
    // NEW: the mockup has no message for the widget that has not finished.
    verification: 'Espera a que termine la verificación para inscribirte.',
  },
  // "Revisa estos 5 puntos para inscribirte."
  reviewTitle: (count) => (count === 1
    ? 'Revisa este punto para inscribirte.'
    : `Revisa estos ${count} puntos para inscribirte.`),
  reviewHint: 'Los marcamos abajo.',
  // The answers of the sign-up. Only `full` and `sent` have a screen in the mockups.
  alerts: {
    // NEW (all of them): the mockups draw no error of the send.
    rate_limited: 'Hay muchas inscripciones en este momento. Espera un minuto e inténtalo de nuevo.',
    verification_failed: 'No pudimos comprobar que eres una persona. Inténtalo de nuevo.',
    invalid: 'No pudimos registrar la inscripción con los datos que escribiste. Revísalos e inténtalo de nuevo.',
    FORBIDDEN: 'Tu sesión terminó. Ingresa de nuevo para inscribirte.',
    DUPLICATE: 'Ya tienes una inscripción a esta clase: mírala en Mi cuenta. Si necesitas cambiarla, escríbenos por WhatsApp.',
    NOT_FOUND: 'No pudimos registrar tu inscripción: tu cuenta todavía no tiene ficha de alumno. Escríbenos por WhatsApp.',
    generic: 'No pudimos enviar tu inscripción. Inténtalo de nuevo.',
    widget: 'No pudimos cargar la verificación de Cloudflare. Recarga la página e inténtalo de nuevo.',
  },
  member: {
    as: (name) => `Te inscribes como ${name}`,
    accepted: 'Aceptaste los',
    and: 'y el',
    atSignUp: 'al crear tu cuenta.',
    saved: 'Esta inscripción queda en tu cuenta.',
    notYou: (firstName) => `Si no eres ${firstName},`,
    signOut: 'cierra sesión',
    notYouEnd: 'e inscríbete con tus datos.',
  },
  full: {
    chip: 'Clase llena',
    title: 'Ya no quedan lugares',
    text: (places) => `Esta clase tiene sus ${places} lugares ocupados, así que ya no recibimos más inscripciones. Mira el horario: puede haber otra clase que te sirva.`,
    back: 'Volver al horario',
  },
  // Publico-ClaseSuelta-Anulada; the number comes after `contact`.
  cancelled: {
    chip: 'Clase anulada',
    title: 'Esta clase se anuló',
    text: (single) => `La clase del ${dayAndMonth(single.date)}, de ${hours(single)}, no se va a dictar y ya no recibe inscripciones. Si ya pagaste, la academia acordará contigo qué hacer con tu pago.`,
    contact: 'También puedes escribirnos por WhatsApp al',
  },
  // Publico-ClaseSuelta-Postergada.
  moved: {
    title: 'Esta clase cambió de fecha',
    text: (offer) => `Era el ${dayAndMonth(offer.movedFrom.date)}, de ${hours(offer.movedFrom)}. Ahora es el ${dayAndMonth(offer.date)}, de ${hours(offer)}. Si ya te inscribiste, tu inscripción y tu pago siguen valiendo.`,
  },
  // NEW: the class ended, was deleted or never existed.
  gone: {
    title: 'Esta clase ya no está disponible',
    text: 'Ya pasó o no existe. Mira el horario: puede haber otra clase que te sirva.',
  },
  sent: {
    chip: 'Pendiente',
    title: 'Inscripción enviada',
    text: (offer) => `Recibimos tu inscripción al ${offer.name} (${dayAndMonth(offer.date)}, ${hours(offer)}, ${formatSoles(offer.price)}). Está pendiente: la academia la confirma cuando registre tu pago.`,
    keep: 'Guarda estos pasos. Sin cuenta no podrás verlos otra vez.',
    // NEW: the signed-in person sees it in Mi cuenta.
    keepMember: 'La ves también en Mi cuenta.',
    howTitle: 'Cómo pagar',
    amount: (price) => `Monto: ${formatSoles(price)}`,
    step1: '1. Paga por QR o por transferencia',
    step1Text: 'También puedes pagar en efectivo en la academia.',
    step2: '2. Envía el comprobante por WhatsApp',
    step3: '3. La academia confirma tu pago',
    step3Text: 'Cuando registre tu pago, tu inscripción pasa de «Pendiente» a «Confirmada» y tienes tu lugar. Si no se paga antes de que termine la clase, la inscripción vence.',
    backLink: 'Volver al horario',
  },
  card: {
    teacher: 'Profesor',
    day: 'Día',
    time: 'Hora',
    price: 'Precio',
    places: 'Lugares',
  },
  schedule: {
    link: 'Ver y inscribirme',
    // The single classes after the week (Publico-Horario, odd/tasks/upcoming-single-classes).
    upcomingTitle: 'Próximas clases sueltas',
    upcomingLead: 'Después de esta semana. Si alguna te interesa, inscríbete desde su tarjeta.',
    noticeTitle: (count) => (count === 1 ? 'Se viene 1 clase suelta' : `Se vienen ${count} clases sueltas`),
    // "Bachata: musicalidad (sáb 12 de diciembre) y 1 más"
    noticeNext: (offer, count) => `${offer.name} (${shortDay(offer.date).toLowerCase()})${count > 1 ? ` y ${count - 1} más` : ''}`,
    noticeLink: 'Ver',
  },
};
