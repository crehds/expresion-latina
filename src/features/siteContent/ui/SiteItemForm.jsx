/**
 * The form of one item of the site's lists (a video, a review): its own fields,
 * then its position and the buttons. `read(values)` answers `{ problem }`, the
 * message to show, or the `{ fields }` to save. `onSave` resolves to a result; a
 * refusal shows the fixed message of its code.
 *
 * `children(control, values)` draws the item's own fields: `control(name, props)`
 * is a labelled control bound to that value.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, SlideOverActions } from '../../../components';
import ControlField from './ControlField';
import {
  CANCEL, POSITION_INVALID, POSITION_LABEL, SAVE, formErrorMessage,
} from './siteContentCopy';

import './css/site-content.css';

export default function SiteItemForm({
  initial, position, read, createLabel = undefined, onSave, onCancel, children,
}) {
  const [values, setValues] = useState({ ...initial, position: String(position) });
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const { problem, fields } = read(values);
    const refusal = problem ?? (/^\d+$/.test(values.position.trim()) ? null : POSITION_INVALID);
    setMessage(refusal);
    if (refusal) return;
    setSaving(true);
    const result = await onSave({ ...fields, position: Number(values.position) });
    setSaving(false);
    if (!result.ok) setMessage(formErrorMessage(result.code));
  };

  const control = (name, props) => (
    <ControlField
      value={values[name]}
      onChange={(event) => {
        const { value } = event.target;
        setValues((previous) => ({ ...previous, [name]: value }));
      }}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...props}
    />
  );

  return (
    <form className="site-content__form" noValidate onSubmit={submit}>
      {message && <p className="site-content__alert" role="alert">{message}</p>}
      {children(control, values)}
      <div className="site-content__position">
        {control('position', { label: POSITION_LABEL, inputMode: 'numeric', maxLength: 4 })}
      </div>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{createLabel ?? SAVE}</Button>
        <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

SiteItemForm.propTypes = {
  initial: PropTypes.objectOf(PropTypes.string).isRequired,
  position: PropTypes.number.isRequired,
  read: PropTypes.func.isRequired,
  createLabel: PropTypes.string,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
  children: PropTypes.func.isRequired,
};
