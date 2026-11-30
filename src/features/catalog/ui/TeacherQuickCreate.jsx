/**
 * The essentials to create a teacher (S15): name and short name. `onCreate(input)`
 * resolves to a result and, on success, the caller opens the new teacher's page. Nothing
 * is sent until the fields pass `validateTeacher` (the id comes from the name).
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { toTeacherInput, validateTeacher } from './TeachersAdminRules';
import {
  CANCEL, CREATE_AND_OPEN, NAME_LABEL, SAVING, SHORT_NAME_LABEL, saveErrorMessage,
} from './teachersAdminCopy';

import './css/teachers-admin.css';

const EMPTY = {
  name: '',
  shortName: '',
  bio: '',
  facebookUrl: '',
  instagramUrl: '',
  tiktokUrl: '',
  birthDate: '',
  achievements: [],
};

export default function TeacherQuickCreate({ teachers, onCreate, onCancel }) {
  const [values, setValues] = useState(EMPTY);
  const [errors, setErrors] = useState({});
  const [failure, setFailure] = useState('');
  const [saving, setSaving] = useState(false);

  const setField = (field, value) => setValues((previous) => ({ ...previous, [field]: value }));

  const handleSubmit = async (event) => {
    event.preventDefault();
    const found = validateTeacher(values, teachers);
    setErrors(found);
    setFailure('');
    if (Object.keys(found).length > 0) {
      return;
    }
    setSaving(true);
    const result = await onCreate(toTeacherInput(values));
    setSaving(false);
    if (!result.ok) {
      setFailure(saveErrorMessage(result.code));
    }
  };

  const input = (field, label) => (
    <Field label={label} error={errors[field]}>
      {({ id, describedBy, invalid }) => (
        <input
          id={id}
          className="field__control"
          value={values[field]}
          onChange={(event) => setField(field, event.target.value)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
        />
      )}
    </Field>
  );

  return (
    <form className="teachers-admin__form" onSubmit={handleSubmit} noValidate>
      {input('name', NAME_LABEL)}
      {input('shortName', SHORT_NAME_LABEL)}
      {failure && <p className="teachers-admin__alert" role="alert">{failure}</p>}
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>
          {saving ? SAVING : CREATE_AND_OPEN}
        </Button>
        <Button onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

TeacherQuickCreate.propTypes = {
  teachers: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  onCreate: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
