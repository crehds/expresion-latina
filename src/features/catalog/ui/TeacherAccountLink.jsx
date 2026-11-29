/**
 * The account a teacher signs in with (S9): who is linked (name and email from the
 * member directory, which only lists members who accepted the privacy notice and
 * confirmed their email), a search to pick another member, and the unlink. An
 * account already linked to another teacher is refused here before asking; the
 * database refuses it too (unique profile). A FORBIDDEN link is explained as the
 * account not meeting the privacy notice / confirmed email rule.
 */
import PropTypes from 'prop-types';
import { useEffect, useId, useState } from 'react';

import useMembership from '../../membership/composition/useMembership';
import useTeachersAdmin from '../composition/useTeachersAdmin';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import {
  ALREADY_LINKED, LINKED_ACCOUNT, LINK_BUTTON, LINK_FORBIDDEN, LINK_SEARCH_BUTTON,
  LINK_SEARCH_LABEL, NO_ACCOUNT, NO_MATCHES, UNKNOWN_ACCOUNT, UNLINK, saveErrorMessage,
} from './teachersAdminCopy';

export default function TeacherAccountLink({ teacherId, links, onChanged }) {
  const admin = useTeachersAdmin();
  const membership = useMembership();
  const inputId = useId();
  const [query, setQuery] = useState('');
  const [found, setFound] = useState(null);
  const [message, setMessage] = useState('');
  const [member, setMember] = useState(null);

  const profileId = links.find((link) => link.teacherId === teacherId)?.profileId ?? null;

  useEffect(() => {
    let current = true;
    setMember(null);
    if (profileId && membership) {
      membership.getMember(profileId).then((result) => {
        if (current) setMember(result.ok ? result.data : { unknown: true });
      });
    }
    return () => { current = false; };
  }, [profileId, membership]);

  if (!admin || !membership) {
    return null;
  }

  const search = async (event) => {
    event.preventDefault();
    setMessage('');
    const result = await membership.searchMembers(query);
    setFound(result.ok ? result.data : []);
    if (!result.ok) setMessage(saveErrorMessage(result.code));
  };

  const link = async (candidate) => {
    if (links.some((row) => row.profileId === candidate.id && row.teacherId !== teacherId)) {
      setMessage(ALREADY_LINKED);
      return;
    }
    const result = await admin.link({ teacherId, profileId: candidate.id });
    if (!result.ok) {
      setMessage(result.code === RESULT_CODES.FORBIDDEN
        ? LINK_FORBIDDEN : saveErrorMessage(result.code));
    } else {
      setMessage('');
    }
    if (result.ok) {
      setFound(null);
      onChanged();
    }
  };

  const unlink = async () => {
    const result = await admin.unlink(teacherId);
    setMessage(result.ok ? '' : saveErrorMessage(result.code));
    if (result.ok) onChanged();
  };

  let current = NO_ACCOUNT;
  if (profileId) {
    current = member && !member.unknown ? `${LINKED_ACCOUNT}: ${member.fullName} (${member.email})` : UNKNOWN_ACCOUNT;
  }

  return (
    <div className="teachers-admin-form__link">
      <p className="text-md">{current}</p>
      {profileId && (
        <button type="button" className="teachers-admin-form__button" onClick={unlink}>{UNLINK}</button>
      )}
      <form role="search" onSubmit={search}>
        <label htmlFor={inputId}>{LINK_SEARCH_LABEL}</label>
        <input
          id={inputId}
          className="teachers-admin-form__input"
          type="search"
          autoComplete="off"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <button type="submit" className="teachers-admin-form__button">{LINK_SEARCH_BUTTON}</button>
      </form>
      {message && <p className="teachers-admin-form__error" role="alert">{message}</p>}
      {found && found.length === 0 && <p className="text-md">{NO_MATCHES}</p>}
      {found && found.length > 0 && (
        <ul>
          {found.map((candidate) => (
            <li key={candidate.id}>
              {`${candidate.fullName} (${candidate.email})`}
              <button
                type="button"
                className="teachers-admin-form__button"
                aria-label={`${LINK_BUTTON} ${candidate.fullName}`}
                onClick={() => link(candidate)}
              >
                {LINK_BUTTON}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

TeacherAccountLink.propTypes = {
  teacherId: PropTypes.string.isRequired,
  links: PropTypes.arrayOf(PropTypes.shape({
    teacherId: PropTypes.string.isRequired, profileId: PropTypes.string.isRequired,
  })).isRequired,
  onChanged: PropTypes.func.isRequired,
};
