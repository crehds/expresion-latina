import { render, waitFor } from '@testing-library/react';

import TurnstileWidget from './TurnstileWidget';

function fakeTurnstile() {
  const api = {
    render: vi.fn(() => 'w1'),
    reset: vi.fn(),
    remove: vi.fn(),
  };
  window.turnstile = api;
  return api;
}

afterEach(() => { delete window.turnstile; });

describe('TurnstileWidget', () => {
  it('draws the widget with the site key and hands the token over, and null when it expires', async () => {
    const api = fakeTurnstile();
    const onToken = vi.fn();

    render(<TurnstileWidget siteKey="site" onToken={onToken} label="Verificación" />);

    await waitFor(() => expect(api.render).toHaveBeenCalledTimes(1));
    const options = api.render.mock.calls[0][1];
    expect(options.sitekey).toBe('site');
    options.callback('tok');
    expect(onToken).toHaveBeenLastCalledWith('tok');
    options['expired-callback']();
    expect(onToken).toHaveBeenLastCalledWith(null);
  });

  it('asks for a new token when resetKey changes, and removes the widget when it goes', async () => {
    const api = fakeTurnstile();
    const { rerender, unmount } = render(
      <TurnstileWidget siteKey="site" onToken={() => {}} resetKey={0} label="v" />,
    );
    await waitFor(() => expect(api.render).toHaveBeenCalled());

    rerender(<TurnstileWidget siteKey="site" onToken={() => {}} resetKey={1} label="v" />);
    expect(api.reset).toHaveBeenCalledWith('w1');

    unmount();
    expect(api.remove).toHaveBeenCalledWith('w1');
  });

  it('reports a failure instead of drawing anything when there is no site key', () => {
    const api = fakeTurnstile();
    const onFailed = vi.fn();

    render(<TurnstileWidget siteKey="" onToken={() => {}} onFailed={onFailed} label="v" />);

    expect(onFailed).toHaveBeenCalledTimes(1);
    expect(api.render).not.toHaveBeenCalled();
  });
});
