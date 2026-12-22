/**
 * What the Datos del estudio form checks before it asks the database, which
 * stays the authority (20261226120000_site_content.sql): the same rules, so each
 * wrong field gets its own message. Values are the form's strings.
 */
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const FACEBOOK = /^https:\/\/([a-z0-9-]+\.)*facebook\.com\/[^\s"'<>]*$/;
const INSTAGRAM = /^https:\/\/([a-z0-9-]+\.)*instagram\.com\/[^\s"'<>]*$/;
const MAP = /^https:\/\/www\.google\.com\/maps\/embed\?pb=[^\s"'<>]+$/;
const PERUVIAN_MOBILE = /^(?:\+?51)?(9\d{8})$/;
const INTERNATIONAL = /^\+[1-9]\d{7,14}$/;

const blankToNull = (text) => text.trim() || null;

// E.164. A Peruvian mobile may come without its country code, as in the people's form.
function toPhone(text) {
  const digits = text.replace(/[\s().-]/g, '');
  const mobile = PERUVIAN_MOBILE.exec(digits);
  return mobile ? `+51${mobile[1]}` : digits;
}

// Google Maps copies a whole <iframe>; only its address is kept. The parsed
// document is inert: nothing in it runs or loads.
function toMapUrl(text) {
  if (!text.includes('<')) return text.trim();
  const frame = new DOMParser().parseFromString(text, 'text/html').querySelector('iframe');
  return frame?.getAttribute('src') ?? text;
}

/** The row to save, and the names of the fields that are wrong. */
export default function readStudio(values) {
  const studio = {
    name: values.name.trim(),
    address: blankToNull(values.address),
    city: blankToNull(values.city),
    country: blankToNull(values.country),
    whatsapp: blankToNull(toPhone(values.whatsapp)),
    email: blankToNull(values.email),
    facebookUrl: blankToNull(values.facebook),
    instagramUrl: blankToNull(values.instagram),
    mapEmbedUrl: blankToNull(toMapUrl(values.map)),
  };
  const wrong = (value, pattern) => value !== null && !pattern.test(value);
  const errors = {
    ...(!studio.name && { name: true }),
    ...(wrong(studio.whatsapp, INTERNATIONAL) && { whatsapp: true }),
    ...(wrong(studio.email, EMAIL) && { email: true }),
    ...(wrong(studio.facebookUrl, FACEBOOK) && { facebook: true }),
    ...(wrong(studio.instagramUrl, INSTAGRAM) && { instagram: true }),
    ...(wrong(studio.mapEmbedUrl, MAP) && { map: true }),
  };
  return { studio, errors };
}
