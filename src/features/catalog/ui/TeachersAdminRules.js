/**
 * What the teacher form checks before it asks the database (S9). The database
 * stays the authority (length CHECKs, the slug id, the birth date format); this
 * gives a message per field first. Values are the form's strings.
 */
import { isIsoDate } from '../../../shared/limaCalendar';
import { toSlug } from '../domain/slug';
import {
  ACHIEVEMENT_INVALID, BIRTH_DATE_INVALID, BIO_TOO_LONG, NAME_DUPLICATE, NAME_INVALID,
  SHORT_NAME_INVALID, URL_INVALID,
} from './teachersAdminCopy';

export const URL_FIELDS = ['facebookUrl', 'instagramUrl', 'tiktokUrl'];

const YEAR = /^\d{4}$/;

function isHttpUrl(text) {
  try {
    return ['http:', 'https:'].includes(new URL(text).protocol);
  } catch {
    return false;
  }
}

const blankToNull = (text) => (text.trim() === '' ? null : text.trim());

/**
 * @param {object} values the form's strings
 * @param {{id: string}[]} teachers the loaded teachers, for the duplicate id
 * @param {string} [editingId] the id of the teacher being edited, if any
 * @returns {Object<string, string>} a message per wrong field; empty when valid
 */
export function validateTeacher(values, teachers, editingId = undefined) {
  const errors = {};
  const name = values.name.trim();
  const id = editingId ?? toSlug(name);
  if (name === '' || name.length > 120 || id === '') {
    errors.name = NAME_INVALID;
  } else if (!editingId && teachers.some((teacher) => teacher.id === id)) {
    errors.name = NAME_DUPLICATE;
  }
  const shortName = values.shortName.trim();
  if (shortName === '' || shortName.length > 60) {
    errors.shortName = SHORT_NAME_INVALID;
  }
  if (values.bio.length > 4000) {
    errors.bio = BIO_TOO_LONG;
  }
  URL_FIELDS.forEach((field) => {
    const text = values[field].trim();
    if (text !== '' && (text.length > 500 || !isHttpUrl(text))) {
      errors[field] = URL_INVALID;
    }
  });
  const birth = values.birthDate.trim();
  if (birth !== '' && !YEAR.test(birth) && !isIsoDate(birth)) {
    errors.birthDate = BIRTH_DATE_INVALID;
  }
  const badRow = values.achievements.some((row) => (
    row.title.trim() === '' || (row.year.trim() !== '' && !YEAR.test(row.year.trim()))
  ));
  if (badRow) {
    errors.achievements = ACHIEVEMENT_INVALID;
  }
  return errors;
}

/** The adapter's input from valid form strings. */
export function toTeacherInput(values) {
  return {
    name: values.name.trim(),
    shortName: values.shortName.trim(),
    bio: values.bio,
    facebookUrl: blankToNull(values.facebookUrl),
    instagramUrl: blankToNull(values.instagramUrl),
    tiktokUrl: blankToNull(values.tiktokUrl),
    birthDate: blankToNull(values.birthDate),
    achievements: values.achievements.map((row) => ({
      title: row.title.trim(),
      year: row.year.trim() === '' ? null : Number(row.year),
    })),
  };
}
