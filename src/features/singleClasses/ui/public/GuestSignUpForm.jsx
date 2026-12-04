/**
 * The sign-up of a visitor with no account (odd/tasks/business-model-d5-single-classes S2, S4, S5,
 * S13): names, a WhatsApp or an email, the two required boxes (terms and privacy notice), the
 * optional marketing box, the Cloudflare check and "Inscribirme". Every wrong field is marked at
 * once and the focus goes to the first. The answer `ok`, `full` and `not_found` leave through
 * `onDone`; any other answer stays here as an alert and the check is asked again.
 */
import PropTypes from 'prop-types';
import { useId, useRef, useState } from 'react';
import { Link } from 'react-router-dom';

import AuthField from '../../../accounts/ui/AuthField';
import useSingleClassSignUp from '../../composition/useSingleClassSignUp';
import validateGuestSignUp from '../../domain/signUp/validateGuestSignUp';
import { COPY } from './singleClassCopy';
import TurnstileWidget from './TurnstileWidget';

import '../../../accounts/ui/css/auth-forms.css';
import './css/single-class.css';

const LEAVES = ['ok', 'full', 'not_found'];

function Check({
  checked, onChange, error = undefined, inputRef = undefined, children,
}) {
  const id = useId();
  return (
    <div className="single-class__check">
      <label className="auth-consent" htmlFor={id}>
        <input
          id={id}
          ref={inputRef}
          className="auth-consent__box"
          type="checkbox"
          checked={checked}
          aria-required="true"
          aria-invalid={error ? 'true' : undefined}
          onChange={(event) => onChange(event.target.checked)}
        />
        <span>{children}</span>
      </label>
      {error && <p className="auth-field__error single-class__check-error">{error}</p>}
    </div>
  );
}
Check.propTypes = {
  checked: PropTypes.bool.isRequired,
  onChange: PropTypes.func.isRequired,
  error: PropTypes.string,
  inputRef: PropTypes.shape({ current: PropTypes.instanceOf(Element) }),
  children: PropTypes.node.isRequired,
};

export default function GuestSignUpForm({ classId, onDone }) {
  const signUp = useSingleClassSignUp();
  const [values, setValues] = useState({
    firstName: '', lastName: '', phone: '', email: '', website: '',
  });
  const [terms, setTerms] = useState(false);
  const [privacy, setPrivacy] = useState(false);
  const [marketing, setMarketing] = useState(false);
  const [token, setToken] = useState(null);
  const [resetKey, setResetKey] = useState(0);
  const [errors, setErrors] = useState({});
  const [alert, setAlert] = useState(null);
  const [sending, setSending] = useState(false);
  const refs = {
    firstName: useRef(null),
    lastName: useRef(null),
    phone: useRef(null),
    email: useRef(null),
    terms: useRef(null),
    privacy: useRef(null),
  };
  const set = (field) => (value) => setValues((current) => ({ ...current, [field]: value }));
  const count = Object.keys(errors).length;
  const message = (field) => (errors[field] ? COPY.errors[field] : undefined);

  const submit = async (event) => {
    event.preventDefault();
    if (sending) return;
    const checks = validateGuestSignUp({
      ...values, termsAccepted: terms, privacyAccepted: privacy, token,
    });
    setErrors(checks.errors);
    setAlert(null);
    if (!checks.valid) {
      const first = ['firstName', 'lastName', 'contact', 'email', 'terms', 'privacy']
        .find((field) => checks.errors[field]);
      refs[first === 'contact' ? 'phone' : first]?.current?.focus();
      return;
    }

    setSending(true);
    const result = await signUp.guest({
      classId,
      firstName: values.firstName.trim(),
      lastName: values.lastName.trim(),
      phone: values.phone.trim(),
      email: values.email.trim(),
      marketing,
      website: values.website,
      token,
    });
    setSending(false);
    if (result.ok && LEAVES.includes(result.data)) {
      onDone(result.data);
      return;
    }
    setAlert(COPY.alerts[result.ok ? result.data : 'generic'] ?? COPY.alerts.generic);
    // A token works once: ask Cloudflare for another.
    setToken(null);
    setResetKey((key) => key + 1);
  };

  return (
    <form className="single-class__form" noValidate aria-label={COPY.formLabel} onSubmit={submit}>
      {count > 0 && (
        <p className="auth-form__alert" role="alert">
          <span>
            <span className="single-class__strong">{COPY.reviewTitle(count)}</span>
            <br />
            <span className="single-class__small">{COPY.reviewHint}</span>
          </span>
        </p>
      )}
      {alert && <p className="auth-form__alert" role="alert">{alert}</p>}
      <div className="single-class__names">
        <AuthField
          label={COPY.firstName}
          name="firstName"
          autoComplete="given-name"
          maxLength={60}
          value={values.firstName}
          onChange={set('firstName')}
          error={message('firstName')}
          inputRef={refs.firstName}
        />
        <AuthField
          label={COPY.lastName}
          name="lastName"
          autoComplete="family-name"
          maxLength={60}
          value={values.lastName}
          onChange={set('lastName')}
          error={message('lastName')}
          inputRef={refs.lastName}
        />
      </div>
      <fieldset className="single-class__contact">
        <legend className="single-class__strong">{COPY.contactLegend}</legend>
        <p className="single-class__hint">{COPY.contactHint}</p>
        <AuthField
          label={COPY.phone}
          name="phone"
          type="tel"
          autoComplete="tel"
          value={values.phone}
          onChange={set('phone')}
          hint={COPY.phoneHint}
          error={message('contact')}
          inputRef={refs.phone}
        />
        <AuthField
          label={COPY.email}
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={set('email')}
          error={message('email')}
          inputRef={refs.email}
        />
      </fieldset>
      <div className="single-class__checks">
        <Check checked={terms} onChange={setTerms} error={message('terms')} inputRef={refs.terms}>
          {COPY.termsBefore}
          {' '}
          <Link className="auth-consent__link" to="/terms" target="_blank" rel="noopener noreferrer">
            {COPY.termsLink}
          </Link>
        </Check>
        <Check
          checked={privacy}
          onChange={setPrivacy}
          error={message('privacy')}
          inputRef={refs.privacy}
        >
          {COPY.privacyBefore}
          {' '}
          <Link className="auth-consent__link" to="/privacy" target="_blank" rel="noopener noreferrer">
            {COPY.privacyLink}
          </Link>
        </Check>
        <Check checked={marketing} onChange={setMarketing}>
          {COPY.marketing}
          <br />
          <span className="single-class__hint">{COPY.marketingHint}</span>
        </Check>
      </div>
      {/* The hidden field only a bot fills: the function answers it "ok" and writes nothing. */}
      <div className="single-class__website" aria-hidden="true">
        <input
          name="website"
          type="text"
          tabIndex={-1}
          autoComplete="off"
          value={values.website}
          onChange={(event) => set('website')(event.target.value)}
        />
      </div>
      <div className="single-class__verification">
        <p className="single-class__strong">{COPY.verification}</p>
        <TurnstileWidget
          label={COPY.verificationLabel}
          resetKey={resetKey}
          onToken={setToken}
          onFailed={() => setAlert(COPY.alerts.widget)}
        />
        {message('verification') && (
          <p className="auth-field__error">{message('verification')}</p>
        )}
      </div>
      <button className="single-class__button" type="submit" disabled={sending}>
        {sending ? COPY.sending : COPY.submit}
      </button>
      <p className="single-class__hint">{COPY.payNote}</p>
    </form>
  );
}

GuestSignUpForm.propTypes = {
  classId: PropTypes.string.isRequired,
  onDone: PropTypes.func.isRequired,
};
