import { render, screen } from '@testing-library/react';

import VideoPlayer from './VideoPlayer';

describe('VideoPlayer', () => {
  it('plays a file of the site in the page', () => {
    render(<VideoPlayer src="/assets/corto.mp4" title="Presentación" />);

    expect(screen.getByTitle('Presentación').tagName).toBe('VIDEO');
  });

  // YouTube refuses to play without a referrer, and the frame waits to be seen.
  it('frames a YouTube video, with its title and the referrer YouTube asks for', () => {
    render(<VideoPlayer src="https://www.youtube-nocookie.com/embed/AbCdEf12345" title="Salsa" />);

    const frame = screen.getByTitle('Salsa');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame).toHaveAttribute('src', 'https://www.youtube-nocookie.com/embed/AbCdEf12345');
    expect(frame).toHaveAttribute('loading', 'lazy');
    expect(frame).toHaveAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
    expect(frame).toHaveAttribute('allowfullscreen');
  });
});
