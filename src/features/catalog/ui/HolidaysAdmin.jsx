/**
 * The holidays the administrator keeps (S7): the list by date, a form to add one
 * (a real date not already on the list, and a name) and buttons to rename or
 * delete one. The day is the key and is never edited. After every write the
 * catalog is read again; a refusal the checks missed shows the generic message.
 */
import {
  useCallback, useEffect, useId, useState,
} from 'react';

import { formatDateOnly } from '../../../shared/dateOnly';
import { isIsoDate } from '../../../shared/limaCalendar';
import useHolidaysAdmin from '../composition/useHolidaysAdmin';
import * as copy from './holidaysAdminCopy';

import './css/holidays-admin.css';

export default function HolidaysAdmin() {
  const formId = useId();
  const services = useHolidaysAdmin();
  const [holidays, setHolidays] = useState(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [editingDay, setEditingDay] = useState(null);
  const [day, setDay] = useState('');
  const [name, setName] = useState('');
  const [message, setMessage] = useState(null);
  const [saving, setSaving] = useState(false);

  const loadCatalog = services?.loadCatalog;
  const load = useCallback(async () => {
    setLoadFailed(false);
    const result = await loadCatalog();
    if (result.ok) {
      setHolidays([...result.data.holidays].sort((a, b) => a.day.localeCompare(b.day)));
    } else {
      setLoadFailed(true);
    }
  }, [loadCatalog]);

  useEffect(() => {
    if (loadCatalog) load();
  }, [loadCatalog, load]);

  if (!services) return null;
  if (loadFailed) {
    return (
      <div>
        <p role="alert">{copy.LOAD_ERROR}</p>
        <button type="button" onClick={load}>{copy.RETRY}</button>
      </div>
    );
  }
  if (!holidays) return <p>{copy.LOADING}</p>;

  const reset = () => {
    setEditingDay(null);
    setDay('');
    setName('');
    setMessage(null);
  };

  const write = async (call) => {
    setSaving(true);
    const result = await call();
    setSaving(false);
    if (!result.ok) {
      setMessage(copy.saveErrorMessage(result.code));
      return false;
    }
    await load();
    return true;
  };

  const validate = () => {
    if (!editingDay && !isIsoDate(day)) return copy.DAY_INVALID;
    if (!editingDay && holidays.some((holiday) => holiday.day === day)) return copy.DAY_TAKEN;
    if (!name.trim()) return copy.NAME_REQUIRED;
    if (name.trim().length > 120) return copy.NAME_TOO_LONG;
    return null;
  };

  const submit = async (event) => {
    event.preventDefault();
    const problem = validate();
    setMessage(problem);
    if (problem) return;
    const trimmed = name.trim();
    const saved = await write(() => (
      editingDay
        ? services.admin.rename(editingDay, trimmed)
        : services.admin.add({ day, name: trimmed })
    ));
    if (saved) reset();
  };

  const remove = async (holiday) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(copy.confirmDelete(holiday.name))) return;
    setMessage(null);
    const removed = await write(() => services.admin.remove(holiday.day));
    if (removed && editingDay === holiday.day) reset();
  };

  return (
    <div className="holidays-admin">
      {message && <p className="holidays-admin__alert" role="alert">{message}</p>}
      {holidays.length === 0 ? <p>{copy.NO_HOLIDAYS}</p> : (
        <ul className="holidays-admin__list">
          {holidays.map((holiday) => (
            <li key={holiday.day} className="holidays-admin__item">
              <span>{formatDateOnly(holiday.day)}</span>
              <span>{holiday.name}</span>
              <button
                type="button"
                disabled={saving}
                aria-label={`${copy.EDIT} ${holiday.name}`}
                onClick={() => {
                  setEditingDay(holiday.day);
                  setDay(holiday.day);
                  setName(holiday.name);
                  setMessage(null);
                }}
              >
                {copy.EDIT}
              </button>
              <button type="button" disabled={saving} aria-label={`${copy.DELETE} ${holiday.name}`} onClick={() => remove(holiday)}>{copy.DELETE}</button>
            </li>
          ))}
        </ul>
      )}
      <form className="holidays-admin__form" noValidate aria-label={editingDay ? copy.EDIT_TITLE : copy.NEW_TITLE} onSubmit={submit}>
        <h3 className="heading-xs">{editingDay ? copy.EDIT_TITLE : copy.NEW_TITLE}</h3>
        <label htmlFor={`${formId}-1`} className="holidays-admin__label">
          {copy.DAY_LABEL}
          <input id={`${formId}-1`} className="holidays-admin__input" type="date" value={day} disabled={Boolean(editingDay)} onChange={(event) => setDay(event.target.value)} />
        </label>
        <label htmlFor={`${formId}-2`} className="holidays-admin__label">
          {copy.NAME_LABEL}
          <input id={`${formId}-2`} className="holidays-admin__input" value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <div className="holidays-admin__actions">
          <button type="submit" className="holidays-admin__primary" disabled={saving}>
            {editingDay ? copy.SAVE : copy.ADD}
          </button>
          {editingDay && <button type="button" disabled={saving} onClick={reset}>{copy.CANCEL}</button>}
        </div>
      </form>
    </div>
  );
}
