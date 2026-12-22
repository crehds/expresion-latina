/**
 * Datos del estudio (odd/tasks/site-content-db S5): the academy's name, address,
 * contact and networks, which the public pages show. The form starts from what
 * the site shows now; a save writes the one row and reads the content again, so
 * the site and this screen agree.
 */
import { useState } from 'react';

import {
  AdminPage, Button, Card, PageState, useAdminBar,
} from '../../../components';
import { useContent } from '../../catalog/composition/ContentProvider';
import useSiteContentAdmin from '../composition/useSiteContentAdmin';
import readStudio from '../domain/studioRules';
import ControlField from './ControlField';
import { SAVE, STUDIO as copy, saveErrorMessage } from './siteContentCopy';

import './css/site-content.css';
import './css/studio-admin.css';

// As the table's lengths.
const MAX = {
  name: 80, address: 200, city: 80, country: 80, email: 254, facebook: 300, instagram: 300,
};

const toValues = (studio) => ({
  name: studio.name ?? '',
  address: studio.address ?? '',
  city: studio.city ?? '',
  country: studio.country ?? '',
  whatsapp: studio.whatsapp ?? '',
  email: studio.email ?? '',
  facebook: studio.social?.facebook ?? '',
  instagram: studio.social?.instagram ?? '',
  map: studio.mapEmbedUrl ?? '',
});

function StudioForm() {
  const admin = useSiteContentAdmin();
  const { studio, retry } = useContent();
  const [values, setValues] = useState(() => toValues(studio));
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    const read = readStudio(values);
    setErrors(read.errors);
    setMessage(null);
    if (Object.keys(read.errors).length > 0) return;
    setSaving(true);
    const result = await admin.updateStudio(read.studio);
    if (result.ok) await retry();
    setSaving(false);
    setMessage(result.ok
      ? { role: 'status', text: copy.SAVED }
      : { role: 'alert', text: saveErrorMessage(result.code) });
  };

  const control = (name, props = {}) => (
    <ControlField
      label={copy.LABELS[name]}
      hint={copy.HINTS[name]}
      error={errors[name] && copy.ERRORS[name]}
      maxLength={MAX[name]}
      value={values[name]}
      onChange={(event) => {
        const { value } = event.target;
        setValues((previous) => ({ ...previous, [name]: value }));
        setMessage(null);
      }}
      // eslint-disable-next-line react/jsx-props-no-spreading
      {...props}
    />
  );

  return (
    <form className="studio-admin" noValidate onSubmit={submit}>
      <div className="studio-admin__column">
        <Card title={copy.ACADEMY}>{control('name')}</Card>
        <Card title={copy.PLACE}>
          {control('address')}
          <div className="studio-admin__pair">
            {control('city')}
            {control('country')}
          </div>
          {control('map', { as: 'textarea', rows: 4 })}
        </Card>
      </div>
      <div className="studio-admin__column">
        <Card title={copy.CONTACT}>
          {control('whatsapp', { type: 'tel' })}
          {control('email', { type: 'email' })}
        </Card>
        <Card title={copy.NETWORKS}>
          {control('facebook', { type: 'url' })}
          {control('instagram', { type: 'url' })}
        </Card>
      </div>
      <div className="studio-admin__actions">
        <Button type="submit" variant="primary" disabled={saving}>{SAVE}</Button>
        {message && <p className="studio-admin__message" role={message.role}>{message.text}</p>}
      </div>
    </form>
  );
}

export default function StudioAdmin() {
  const admin = useSiteContentAdmin();
  const { status, retry } = useContent();
  const inBar = useAdminBar();
  if (!admin) return null;

  return (
    <AdminPage title={copy.TITLE} description={inBar ? copy.PHONE_SUBTITLE : copy.LEAD}>
      {inBar && <p className="site-content__lead">{copy.LEAD}</p>}
      {status === 'loading' && <PageState kind="loading" message={copy.LOADING} />}
      {status === 'error' && <PageState kind="error" message={copy.LOAD_ERROR} onRetry={retry} />}
      {status === 'ready' && <StudioForm />}
    </AdminPage>
  );
}
