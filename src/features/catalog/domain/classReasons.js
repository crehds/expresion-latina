/**
 * What a reason of a class change must hold before it is sent (odd/tasks/class-reasons S3):
 * a reason, the detail when it is "other", and at most 500 characters of detail.
 */
const MAX_DETAIL = 500;

export function checkReason({ reasonId, detail }) {
  const text = detail.trim();
  const errors = {};
  if (!reasonId) errors.reason = 'required';
  if (reasonId === 'other' && !text) errors.detail = 'required';
  if (text.length > MAX_DETAIL) errors.detail = 'tooLong';
  return { errors, value: { reasonId, detail: text || null } };
}

/** What a form starts from: the stored reason, if any. */
export const toReasonInput = (reason) => ({ reasonId: reason?.id ?? '', detail: reason?.detail ?? '' });
