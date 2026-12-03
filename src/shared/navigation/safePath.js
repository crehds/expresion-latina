/** Returns `path` only when it is an in-app path ("/x", never "//x" or a URL). */
export function safePath(path, fallback = '/') {
  // A browser drops tabs and newlines from a URL, so "/\t/x" would read as "//x": refuse them.
  // eslint-disable-next-line no-control-regex
  const ok = typeof path === 'string' && /^\/(?![/\\])/.test(path) && !/[\u0000-\u001f\u007f]/.test(path);
  return ok ? path : fallback;
}

export default safePath;
