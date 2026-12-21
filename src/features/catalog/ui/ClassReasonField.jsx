/**
 * Why a class is cancelled, postponed or replaced (odd/tasks/class-reasons S2 S3): a reason from
 * the list, grouped by who is responsible, and its detail. `onReady(false)` while the list cannot
 * be chosen from, so the form is not sent.
 */
import PropTypes from 'prop-types';
import {
  useCallback, useEffect, useId, useState,
} from 'react';

import { Button, Field } from '../../../components';
import {
  CHOOSE_REASON, FIELD_DETAIL, FIELD_DETAIL_OPTIONAL, FIELD_REASON, REASONS_LOAD_ERROR,
  REASON_DETAIL_ERRORS, REASON_GROUPS, REASON_HINT, REASON_REQUIRED, RESPONSIBLE, RETRY,
} from './coursesAdminCopy';

import './css/courses-admin.css';

export default function ClassReasonField({
  coursesAdmin, value, errors, onChange, onReady,
}) {
  const [reasons, setReasons] = useState(null);
  const [failed, setFailed] = useState(false);
  const noteId = useId();

  const load = useCallback(async () => {
    setFailed(false);
    onReady(false);
    let result;
    try {
      result = await coursesAdmin.listChangeReasons();
    } catch {
      result = { ok: false };
    }
    if (result.ok) setReasons(result.data);
    else setFailed(true);
    onReady(result.ok);
  }, [coursesAdmin, onReady]);

  useEffect(() => { load(); }, [load]);

  const responsible = RESPONSIBLE[reasons?.find((r) => r.id === value.reasonId)?.party];
  const describe = (...ids) => ids.filter(Boolean).join(' ') || undefined;

  return (
    <>
      {failed && (
        <div className="courses-admin__alert text-md" role="alert">
          <p>{REASONS_LOAD_ERROR}</p>
          <Button size="sm" onClick={load}>{RETRY}</Button>
        </div>
      )}
      <Field label={FIELD_REASON} error={errors.reason && REASON_REQUIRED}>
        {({ id, describedBy }) => (
          <>
            <select
              className="field__control"
              id={id}
              aria-describedby={describe(responsible && noteId, describedBy)}
              disabled={!reasons}
              value={value.reasonId}
              onChange={(event) => onChange({ ...value, reasonId: event.target.value })}
            >
              <option value="">{CHOOSE_REASON}</option>
              {reasons && REASON_GROUPS.map(([party, label]) => (
                <optgroup key={party} label={label}>
                  {reasons.filter((r) => r.party === party)
                    .map((r) => <option key={r.id} value={r.id}>{r.label}</option>)}
                </optgroup>
              ))}
            </select>
            {responsible && <p className="field__hint" id={noteId}>{responsible}</p>}
          </>
        )}
      </Field>
      <Field
        label={value.reasonId === 'other' ? FIELD_DETAIL : FIELD_DETAIL_OPTIONAL}
        error={errors.detail && REASON_DETAIL_ERRORS[errors.detail]}
      >
        {({ id, describedBy }) => (
          <>
            <textarea
              className="field__control"
              id={id}
              aria-describedby={describe(`${id}-note`, describedBy)}
              rows={3}
              value={value.detail}
              onChange={(event) => onChange({ ...value, detail: event.target.value })}
            />
            <p className="field__hint" id={`${id}-note`}>{REASON_HINT}</p>
          </>
        )}
      </Field>
    </>
  );
}

ClassReasonField.propTypes = {
  coursesAdmin: PropTypes.shape({ listChangeReasons: PropTypes.func }).isRequired,
  value: PropTypes.shape({ reasonId: PropTypes.string, detail: PropTypes.string }).isRequired,
  /** The `errors` of `checkReason`. */
  errors: PropTypes.shape({ reason: PropTypes.string, detail: PropTypes.string }).isRequired,
  onChange: PropTypes.func.isRequired,
  onReady: PropTypes.func.isRequired,
};
