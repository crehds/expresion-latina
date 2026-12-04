/**
 * The checks of the guest sign-up form (odd/tasks/business-model-d5-single-classes S2, S5, S13).
 *
 * They only save a round trip: the database stays the authority (it normalizes the contact and
 * answers 22023 for what it cannot use). Results hold KEYS only; the form maps each to its words.
 * Every wrong field is reported at once, in the order the form shows them.
 */
import { validateSignIn } from '../../../accounts/domain/signupValidation';

const blank = (value) => typeof value !== 'string' || value.trim() === '';

// The shape check is the one of the sign-in form: a space, a missing @ or a missing part is wrong.
const emailShapeIsWrong = (email) => (
  validateSignIn({ email: email.trim(), password: 'x' }).errors.email === 'invalid'
);

/**
 * `errors` may hold `firstName`, `lastName` ('required'), `contact` ('required': no WhatsApp and
 * no usable email), `email` ('invalid'), `terms`, `privacy`, `verification` ('required').
 */
export default function validateGuestSignUp({
  firstName, lastName, phone, email, termsAccepted, privacyAccepted, token,
} = {}) {
  const emailWritten = !blank(email);
  const emailWrong = emailWritten && emailShapeIsWrong(email);
  const checks = [
    ['firstName', blank(firstName)],
    ['lastName', blank(lastName)],
    ['contact', blank(phone) && (!emailWritten || emailWrong)],
    ['email', emailWrong],
    ['terms', termsAccepted !== true],
    ['privacy', privacyAccepted !== true],
    ['verification', blank(token)],
  ];
  const errors = Object.fromEntries(
    checks.filter(([, wrong]) => wrong).map(([field]) => [
      field, field === 'email' ? 'invalid' : 'required',
    ]),
  );
  return { valid: Object.keys(errors).length === 0, errors };
}
