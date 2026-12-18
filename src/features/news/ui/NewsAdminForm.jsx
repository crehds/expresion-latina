/**
 * The form of one poster (odd/tasks/news-admin S3): its image, what it says and
 * the days the home page shows it. A new poster needs an image; an edited one
 * keeps its own unless another is chosen. The line under the dates says what the
 * home page will do with them. Checks the fields before `onSave`, which resolves
 * to a result; a refusal shows the fixed message of its code.
 */
import PropTypes from 'prop-types';
import { useId, useRef, useState } from 'react';

import { Button, Field, SlideOverActions } from '../../../components';
import { visibilityLine } from '../domain/newsDates';
import * as copy from './newsAdminCopy';

// What the `news` bucket takes (20261218120000_news.sql).
const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BYTES = 5 * 1024 * 1024;
const MAX_DESCRIPTION = 500;

export default function NewsAdminForm({
  news = undefined, today, onSave, onCancel,
}) {
  const [file, setFile] = useState(null);
  const [description, setDescription] = useState(news?.description ?? '');
  const [showFrom, setShowFrom] = useState(news?.showFrom ?? '');
  const [showUntil, setShowUntil] = useState(news?.showUntil ?? '');
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);
  const inputRef = useRef(null);
  const inputId = useId();
  const line = visibilityLine(showFrom, showUntil, today);

  const drop = (event) => {
    event.preventDefault();
    const { files } = event.dataTransfer;
    if (!files?.length) return;
    try {
      // So the input names the dropped file, as when it is chosen.
      inputRef.current.files = files;
    } catch {
      // A browser that refuses it still sends the file kept below.
    }
    setFile(files[0]);
  };

  const validate = () => {
    if (!news && !file) return copy.POSTER_REQUIRED;
    if (file && !TYPES.includes(file.type)) return copy.POSTER_TYPE;
    if (file && file.size > MAX_BYTES) return copy.POSTER_TOO_BIG;
    if (!description.trim()) return copy.DESCRIPTION_REQUIRED;
    if (description.trim().length > MAX_DESCRIPTION) return copy.DESCRIPTION_TOO_LONG;
    // No start date, or an end before it: the line under the dates says which.
    if (!showFrom || line.warning) return line.text;
    return null;
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate();
    setMessage(problem);
    if (problem) return;
    setSaving(true);
    const result = await onSave({
      file, description: description.trim(), showFrom, showUntil,
    });
    setSaving(false);
    if (!result.ok) setMessage(copy.saveErrorMessage(result.code));
  };

  return (
    <form className="news-form" noValidate onSubmit={submit}>
      {message && <p role="alert">{message}</p>}
      <div className="news-form__poster">
        {/* The file input below carries the name; this is the visible label. */}
        <span className="field__label" aria-hidden="true">{copy.POSTER_LABEL}</span>
        {news && (
          <div className="news-form__current">
            <img className="news-poster" src={news.url} alt="" />
            <span>{copy.CURRENT_POSTER}</span>
          </div>
        )}
        {/* The input inside takes a click and the keyboard; a drop on the area is a shortcut. */}
        <label
          className="news-form__drop"
          htmlFor={inputId}
          onDragOver={(event) => event.preventDefault()}
          onDrop={drop}
        >
          <span className="news-form__drop-title">{copy.DROP}</span>
          <input
            ref={inputRef}
            id={inputId}
            className="news-form__file"
            type="file"
            aria-label={copy.POSTER_LABEL}
            accept={TYPES.join(',')}
            onChange={(event) => setFile(event.target.files[0] ?? null)}
          />
        </label>
      </div>
      <Field label={copy.DESCRIPTION_LABEL} hint={copy.DESCRIPTION_HINT}>
        {({ id, describedBy }) => (
          <textarea className="field__control" id={id} aria-describedby={describedBy} rows={4} value={description} onChange={(event) => setDescription(event.target.value)} />
        )}
      </Field>
      <div className="news-form__dates">
        <Field label={copy.FROM_LABEL}>
          {({ id, describedBy }) => (
            <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={showFrom} onChange={(event) => setShowFrom(event.target.value)} />
          )}
        </Field>
        <Field label={copy.UNTIL_LABEL}>
          {({ id, describedBy }) => (
            <input className="field__control" id={id} aria-describedby={describedBy} type="date" value={showUntil} onChange={(event) => setShowUntil(event.target.value)} />
          )}
        </Field>
      </div>
      <p role="status" className={line.warning ? 'news-form__line news-form__line--warning' : 'news-form__line'}>
        {line.text}
      </p>
      <SlideOverActions>
        <Button type="submit" variant="primary" disabled={saving}>{news ? copy.SAVE : copy.CREATE}</Button>
        <Button disabled={saving} onClick={onCancel}>{copy.CANCEL}</Button>
      </SlideOverActions>
    </form>
  );
}

NewsAdminForm.propTypes = {
  news: PropTypes.shape({
    url: PropTypes.string,
    description: PropTypes.string.isRequired,
    showFrom: PropTypes.string.isRequired,
    showUntil: PropTypes.string,
  }),
  today: PropTypes.string.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
