import validateGuestSignUp from './validateGuestSignUp';

const GOOD = {
  firstName: 'Marcela',
  lastName: 'Rojas',
  phone: '+51 999 888 777',
  email: '',
  termsAccepted: true,
  privacyAccepted: true,
  token: 'tok',
};
const errorsOf = (extra) => validateGuestSignUp({ ...GOOD, ...extra }).errors;

describe('validateGuestSignUp', () => {
  it('accepts a WhatsApp alone, an email alone or both', () => {
    expect(validateGuestSignUp(GOOD)).toEqual({ valid: true, errors: {} });
    expect(validateGuestSignUp({ ...GOOD, phone: '', email: 'm@example.test' }).valid).toBe(true);
    expect(validateGuestSignUp({ ...GOOD, email: 'm@example.test' }).valid).toBe(true);
  });

  it('asks for the names, trimmed', () => {
    expect(errorsOf({ firstName: '  ', lastName: '' })).toEqual({
      firstName: 'required', lastName: 'required',
    });
  });

  it('asks for a WhatsApp or an email when both are empty', () => {
    expect(errorsOf({ phone: ' ', email: '' })).toEqual({ contact: 'required' });
  });

  it('flags an email of the wrong shape, and asks for a contact when no WhatsApp backs it up', () => {
    expect(errorsOf({ email: 'marcela.rojas@' })).toEqual({ email: 'invalid' });
    expect(errorsOf({ phone: '', email: 'marcela.rojas@' })).toEqual({
      contact: 'required', email: 'invalid',
    });
  });

  it('needs both boxes and the verification', () => {
    expect(errorsOf({ termsAccepted: false, privacyAccepted: undefined, token: '' })).toEqual({
      terms: 'required', privacy: 'required', verification: 'required',
    });
  });

  it('reports every wrong field at once (the five of the mockup, plus the verification)', () => {
    const { errors } = validateGuestSignUp({
      firstName: '', lastName: 'Rojas', phone: '', email: 'marcela.rojas@',
    });
    expect(Object.keys(errors)).toEqual(
      ['firstName', 'contact', 'email', 'terms', 'privacy', 'verification'],
    );
  });

  it('is not valid for no input at all', () => {
    expect(validateGuestSignUp().valid).toBe(false);
  });
});
