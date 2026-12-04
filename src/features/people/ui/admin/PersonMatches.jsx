/**
 * The possible account matches of one person (S2): the administrator confirms each link, nothing
 * links by itself. `onLink(match)` resolves to a result.
 */
import PropTypes from 'prop-types';
import { useEffect, useState } from 'react';

import { Button, PageState } from '../../../../components';
import * as copy from './peopleAdminCopy';

export default function PersonMatches({ personId, listMatches, onLink }) {
  const [matches, setMatches] = useState(null);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let current = true;
    (async () => {
      const result = await listMatches(personId);
      if (!current) return;
      setFailed(!result.ok);
      if (result.ok) setMatches(result.data);
    })();
    return () => { current = false; };
  }, [personId, listMatches, attempt]);

  if (failed) return <PageState kind="error" message={copy.LOAD_ERROR} onRetry={() => setAttempt((n) => n + 1)} />;
  if (!matches) return <PageState kind="loading" message={copy.LOADING} />;

  const link = async (match) => {
    // eslint-disable-next-line no-alert -- one link joins two records, one native confirmation
    if (!window.confirm(copy.confirmLink(match.personFullName, match.accountFullName))) return;
    const result = await onLink(match);
    if (!result.ok) setMessage(copy.errorMessage(result.code));
  };

  return (
    <div className="people-form">
      <p className="text-md">{copy.MATCH_TEXT}</p>
      {message && <p className="text-md" role="alert">{message}</p>}
      {matches.length === 0 && <p className="text-md">{copy.NO_MATCHES}</p>}
      <ul className="people-matches">
        {matches.map((match) => (
          <li key={match.accountPersonId}>
            <p className="text-md">
              <strong>{match.accountFullName}</strong>
              {' '}
              ·
              {' '}
              {match.email}
            </p>
            <Button variant="primary" onClick={() => link(match)}>{copy.linkTo(match.accountFullName)}</Button>
          </li>
        ))}
      </ul>
    </div>
  );
}

PersonMatches.propTypes = {
  personId: PropTypes.string.isRequired,
  listMatches: PropTypes.func.isRequired,
  onLink: PropTypes.func.isRequired,
};
