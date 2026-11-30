// An UPDATE or a DELETE that matches no row is a success with no rows to
// PostgREST (a stale id, or RLS hiding the row); callers ask for the ids they
// touched with `.select('id')` and an empty answer becomes NOT_FOUND.
const NO_ROW_MATCHED = { code: 'P0002', message: 'no row matched' };

export default function requireRows(answer) {
  const matched = Array.isArray(answer.data) && answer.data.length > 0;
  return answer.error || matched ? answer : { data: null, error: NO_ROW_MATCHED };
}
