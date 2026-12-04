// A stand-in for the supabase-js client. An rpc is logged as { rpc, args }; a table chain as
// { table, calls: [[method, ...args]] }. Each resolves to the next programmed answer, or an
// empty success.
export default function fakeClient(answers = []) {
  const statements = [];
  const queue = [...answers];
  const next = () => (queue.length ? queue.shift() : { data: null, error: null });
  const client = {
    rpc: async (name, args) => { statements.push({ rpc: name, args }); return next(); },
    from(table) {
      const statement = { table, calls: [] };
      statements.push(statement);
      const builder = new Proxy({}, {
        get(_, method) {
          if (method === 'then') return (resolve) => resolve(next());
          return (...args) => { statement.calls.push([method, ...args]); return builder; };
        },
      });
      return builder;
    },
  };
  return { client, statements };
}

export const withCode = (code, message = 'x', details = null) => ({
  data: null, error: { code, message, details },
});
