import { youtubeIdOf } from './youtube';

describe('youtubeIdOf', () => {
  it.each([
    'https://www.youtube.com/watch?v=AbCdEf-_123',
    'https://m.youtube.com/watch?v=AbCdEf-_123&t=12s',
    ' https://youtu.be/AbCdEf-_123?si=share ',
    'https://youtube.com/shorts/AbCdEf-_123',
    'https://www.youtube.com/live/AbCdEf-_123',
    'https://www.youtube.com/embed/AbCdEf-_123',
    'youtu.be/AbCdEf-_123',
    'www.youtube.com/watch?v=AbCdEf-_123',
  ])('finds the video of %s', (link) => {
    expect(youtubeIdOf(link)).toBe('AbCdEf-_123');
  });

  it.each([
    '',
    'AbCdEf-_123',
    'https://www.youtube.com/@elevenchars',
    'https://www.youtube.com/watch?v=short',
    'https://www.youtube.com/c/AcademiaLat',
    'https://vimeo.com/AbCdEf-_123',
    'https://www.youtube.com@evil.test/embed/AbCdEf-_123',
    'https://www.youtube.com/watch?v=AbCdEf-_123"><script>',
    'data:text/html,AbCdEf-_123',
  ])('finds none in "%s"', (link) => {
    expect(youtubeIdOf(link)).toBeNull();
  });
});
