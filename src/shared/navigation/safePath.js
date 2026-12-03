/** Returns `path` only when it is an in-app path ("/x", never "//x" or a URL). */
export function safePath(path, fallback = '/') {
  const ok = typeof path === 'string' && /^\/(?![/\\])/.test(path);
  return ok ? path : fallback;
}

export default safePath;
