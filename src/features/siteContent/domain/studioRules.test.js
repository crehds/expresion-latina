import readStudio from './studioRules';

const EMPTY = {
  name: 'Academia', address: '', city: '', country: '', whatsapp: '', email: '', facebook: '', instagram: '', map: '',
};
const errorsOf = (values) => Object.keys(readStudio({ ...EMPTY, ...values }).errors);
const studioOf = (values) => readStudio({ ...EMPTY, ...values }).studio;

const MAP = 'https://www.google.com/maps/embed?pb=!1m18!1m12!2sExpresi%C3%B3n';

describe('readStudio', () => {
  it('trims every value and leaves an empty one as null', () => {
    expect(studioOf({ name: ' Academia ', address: ' Av. Uno 1 ', city: '  ' })).toEqual({
      name: 'Academia', address: 'Av. Uno 1', city: null, country: null, whatsapp: null, email: null, facebookUrl: null, instagramUrl: null, mapEmbedUrl: null,
    });
  });

  it('asks for the name', () => {
    expect(errorsOf({ name: ' ' })).toEqual(['name']);
  });

  it.each([
    ['+51 960 507 583', '+51960507583'],
    ['960507583', '+51960507583'],
    ['51960507583', '+51960507583'],
    ['+34 (600) 11-22-33', '+34600112233'],
  ])('keeps the WhatsApp number "%s" with its country code', (typed, stored) => {
    expect(studioOf({ whatsapp: typed }).whatsapp).toBe(stored);
  });

  it.each(['12345', '34600112233', 'hola', '+0123456789'])('refuses the WhatsApp number "%s"', (whatsapp) => {
    expect(errorsOf({ whatsapp })).toEqual(['whatsapp']);
  });

  it.each(['hola', 'hola@', 'hola@academia', 'ho la@academia.pe'])('refuses the email "%s"', (email) => {
    expect(errorsOf({ email })).toEqual(['email']);
  });

  // The database refuses the same ones (site_content.test.sql).
  it.each([
    'facebook.com/academia',
    'http://www.facebook.com/academia',
    'https://www.facebook.com@evil.test/',
    'https://facebook.com.evil.test/',
    'https://www.instagram.com/academia',
  ])('refuses "%s" as the Facebook page', (facebook) => {
    expect(errorsOf({ facebook })).toEqual(['facebook']);
  });

  it('takes the page of each network', () => {
    expect(studioOf({ facebook: 'https://www.facebook.com/a', instagram: 'https://instagram.com/a' }))
      .toMatchObject({ facebookUrl: 'https://www.facebook.com/a', instagramUrl: 'https://instagram.com/a' });
    expect(errorsOf({ instagram: 'https://www.facebook.com/a' })).toEqual(['instagram']);
  });

  it('takes the address of the map out of what Google Maps copies', () => {
    const html = `<iframe src="${MAP}" width="600" height="450" style="border:0;" allowfullscreen="" loading="lazy"></iframe>`;

    expect(studioOf({ map: html }).mapEmbedUrl).toBe(MAP);
    expect(studioOf({ map: ` ${MAP} ` }).mapEmbedUrl).toBe(MAP);
  });

  it.each([
    'https://maps.app.goo.gl/abc',
    'https://www.google.com/maps/place/Academia',
    '<iframe src="https://evil.test/maps/embed?pb=1"></iframe>',
    '<p>nada</p>',
  ])('refuses "%s" as the map', (map) => {
    expect(errorsOf({ map })).toEqual(['map']);
  });
});
