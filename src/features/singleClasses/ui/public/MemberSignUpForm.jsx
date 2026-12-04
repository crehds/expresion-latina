/**
 * The sign-up of a signed-in person: as themselves, with the terms and the notice they accepted
 * when they made the account (odd/tasks/business-model-d5-single-classes S11 layer 1). One button.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Link } from 'react-router-dom';

import useSingleClassSignUp from '../../composition/useSingleClassSignUp';
import { COPY } from './singleClassCopy';

import '../../../accounts/ui/css/auth-forms.css';
import './css/single-class.css';

const initials = (name) => name.split(/\s+/).filter(Boolean).slice(0, 2)
  .map((word) => word[0].toUpperCase())
  .join('');

export default function MemberSignUpForm({
  classId, name, email, onDone, onSignOut,
}) {
  const signUp = useSingleClassSignUp();
  const [alert, setAlert] = useState(null);
  const [sending, setSending] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    if (sending) return;
    setSending(true);
    setAlert(null);
    const result = await signUp.member(classId);
    setSending(false);
    if (result.ok) {
      onDone(result.data);
      return;
    }
    setAlert(COPY.alerts[result.code] ?? COPY.alerts.generic);
  };

  return (
    <form className="single-class__form" noValidate aria-label={COPY.formLabel} onSubmit={submit}>
      {alert && <p className="auth-form__alert" role="alert">{alert}</p>}
      <div className="single-class__who">
        <span className="single-class__avatar" aria-hidden="true">{initials(name)}</span>
        <span className="single-class__who-text">
          <span className="single-class__strong">{COPY.member.as(name)}</span>
          <br />
          <span className="single-class__small">{email}</span>
        </span>
      </div>
      <p className="single-class__accepted">
        <span className="single-class__tick" aria-hidden="true">✓</span>
        <span>
          {COPY.member.accepted}
          {' '}
          <Link className="auth-consent__link" to="/terms" target="_blank" rel="noopener noreferrer">
            {COPY.termsLink}
          </Link>
          {' '}
          {COPY.member.and}
          {' '}
          <Link className="auth-consent__link" to="/privacy" target="_blank" rel="noopener noreferrer">
            {COPY.privacyLink}
          </Link>
          {' '}
          {COPY.member.atSignUp}
        </span>
      </p>
      <p className="single-class__small">
        {COPY.member.saved}
        {' '}
        {COPY.member.notYou(name.split(/\s+/)[0])}
        {' '}
        <button className="single-class__linkbutton" type="button" onClick={onSignOut}>
          {COPY.member.signOut}
        </button>
        {' '}
        {COPY.member.notYouEnd}
      </p>
      <button className="single-class__button" type="submit" disabled={sending}>
        {sending ? COPY.sending : COPY.submit}
      </button>
      <p className="single-class__hint">{COPY.payNote}</p>
    </form>
  );
}

MemberSignUpForm.propTypes = {
  classId: PropTypes.string.isRequired,
  name: PropTypes.string.isRequired,
  email: PropTypes.string.isRequired,
  onDone: PropTypes.func.isRequired,
  onSignOut: PropTypes.func.isRequired,
};
