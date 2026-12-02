/**
 * The phone and the marketing box of Mi cuenta (S3, S11). A member's phone is saved or removed
 * (blank) and the marketing consent is granted or withdrawn; after each change the person is read
 * again, so what is shown is what the database holds. Without a person there is nothing to change.
 */
import PropTypes from 'prop-types';
import { useEffect, useId, useState } from 'react';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { formatDateOnlyOrNull } from '../../../../shared/dateOnly';
import useMyPerson from '../../composition/useMyPerson';
import {
  AUTHORIZE, AUTHORIZE_AGAIN, MARKETING_TEXT, MARKETING_WITHDRAWN, NO_CONTACT, PHONE_HINT,
  PHONE_LABEL, PHONE_REMOVED, PHONE_SAVED, REMOVE_PHONE, SAVE_PHONE, WITHDRAW, grantedLine,
  marketingErrorMessage, phoneErrorMessage,
} from './accountPersonCopy';

// A timestamp is a day in Lima, the way the page writes the consent line.
const day = (timestamp) => formatDateOnlyOrNull(
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Lima' }).format(new Date(timestamp)),
);

export default function MyContact({ person = null, reload }) {
  const myPerson = useMyPerson();
  const phoneId = useId();
  const [phone, setPhone] = useState(person?.phone ?? '');
  const [busy, setBusy] = useState(false);
  const [phoneError, setPhoneError] = useState(null);
  const [phoneNotice, setPhoneNotice] = useState(null);
  const [marketingError, setMarketingError] = useState(null);

  useEffect(() => { setPhone(person?.phone ?? ''); }, [person?.phone]);

  if (!myPerson) {
    return null;
  }
  if (!person) {
    return <p className="text-md account__text">{NO_CONTACT}</p>;
  }

  const savePhone = async (value, notice) => {
    setBusy(true);
    setPhoneError(null);
    setPhoneNotice(null);
    const result = await myPerson.setPhone(value);
    if (result.ok) {
      setPhoneNotice(notice);
      await reload();
    } else {
      setPhoneError(result.code ?? RESULT_CODES.UNKNOWN);
    }
    setBusy(false);
  };

  const changeMarketing = async (granted) => {
    setBusy(true);
    setMarketingError(null);
    const result = await myPerson.setMarketing(granted);
    if (result.ok) {
      await reload();
    } else {
      setMarketingError(result.code ?? RESULT_CODES.UNKNOWN);
    }
    setBusy(false);
  };

  const withdrawn = !person.marketingGranted && person.marketingWithdrawnAt;
  const buttonText = person.marketingGranted
    ? WITHDRAW
    : (withdrawn && AUTHORIZE_AGAIN) || AUTHORIZE;
  const errorId = `${phoneId}-error`;

  return (
    <>
      <form
        className="account__form"
        noValidate
        onSubmit={(event) => { event.preventDefault(); savePhone(phone.trim(), PHONE_SAVED); }}
      >
        <label className="account__field" htmlFor={phoneId}>
          {PHONE_LABEL}
          <input
            id={phoneId}
            className="account__input"
            type="tel"
            autoComplete="tel"
            value={phone}
            aria-invalid={phoneError ? 'true' : undefined}
            aria-describedby={phoneError ? errorId : undefined}
            onChange={(event) => setPhone(event.target.value)}
          />
        </label>
        <p className="account__hint">{PHONE_HINT}</p>
        {phoneError && (
          <p className="account__message" id={errorId} role="alert">{phoneErrorMessage(phoneError)}</p>
        )}
        {phoneNotice && <p className="account__message" role="status">{phoneNotice}</p>}
        <div className="account__actions">
          <button type="submit" className="auth-button account__button" disabled={busy}>
            {SAVE_PHONE}
          </button>
          {person.phone && (
            <button
              type="button"
              className="auth-button account__button"
              disabled={busy}
              onClick={() => savePhone('', PHONE_REMOVED)}
            >
              {REMOVE_PHONE}
            </button>
          )}
        </div>
      </form>

      <div className="account__marketing">
        <p className="account__consent">
          <span
            aria-hidden="true"
            className={`account__box${person.marketingGranted ? ' account__box--on' : ''}`}
          >
            {person.marketingGranted && (
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                <path d="M5 12l5 5L20 7" />
              </svg>
            )}
          </span>
          <span>
            <span className="account__name">{MARKETING_TEXT}</span>
            {person.marketingGranted && (
              <span className="account__line">{grantedLine(day(person.marketingGrantedAt))}</span>
            )}
            {withdrawn && <span className="account__line">{MARKETING_WITHDRAWN}</span>}
          </span>
        </p>
        {marketingError && (
          <p className="account__message" role="alert">{marketingErrorMessage(marketingError)}</p>
        )}
        <button
          type="button"
          className="auth-button account__button"
          disabled={busy}
          onClick={() => changeMarketing(!person.marketingGranted)}
        >
          {buttonText}
        </button>
      </div>
    </>
  );
}

MyContact.propTypes = {
  person: PropTypes.shape({
    phone: PropTypes.string,
    marketingGranted: PropTypes.bool,
    marketingGrantedAt: PropTypes.string,
    marketingWithdrawnAt: PropTypes.string,
  }),
  reload: PropTypes.func.isRequired,
};
