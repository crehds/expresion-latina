import { safePath } from './safePath';

describe('safePath', () => {
  it.each([
    '//evil.example', '/\\evil.example', 'https://evil.example',
    `${'javascript'}:alert(1)`, {}, 42, undefined, null, '',
  ])('falls back for %j', (value) => expect(safePath(value)).toBe('/'));

  it('keeps an in-app path with its search and hash', () => {
    expect(safePath('/admin/people?x=1#h')).toBe('/admin/people?x=1#h');
  });

  // A browser drops tabs and newlines from a URL, so "/\t/x" would read as "//x".
  it.each(['/\t/evil.example', '/\n/evil.example', '/admin\r/people'])(
    'falls back for a path with a control character %j',
    (value) => expect(safePath(value)).toBe('/'),
  );

  it('uses the fallback it is given', () => {
    expect(safePath('//evil.example', null)).toBeNull();
  });
});
