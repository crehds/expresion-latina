import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

import { safePath } from './safePath';
import useBack from './useBack';

function Probe() {
  const { to, label } = useBack({ to: '/admin/people', label: 'Volver a personas' });
  return <a href={to}>{label}</a>;
}

const renderAt = (entry) => render(
  <MemoryRouter initialEntries={[entry]}><Probe /></MemoryRouter>,
);

describe('useBack', () => {
  it('returns where the user came from', () => {
    renderAt({
      pathname: '/admin/people/1',
      state: { back: { to: '/admin/attendance?open=2026-12-03', label: 'Volver a asistencia' } },
    });

    const link = screen.getByRole('link', { name: 'Volver a asistencia' });
    expect(link).toHaveAttribute('href', '/admin/attendance?open=2026-12-03');
  });

  it('falls back with no state', () => {
    renderAt('/admin/people/1');

    expect(screen.getByRole('link', { name: 'Volver a personas' }))
      .toHaveAttribute('href', '/admin/people');
  });

  it.each([
    [{ to: '//evil.example', label: 'x' }],
    [{ to: 'https://evil.example', label: 'x' }],
    [{ to: '/ok' }],
    ['nope'],
  ])('falls back on an unusable origin %j', (back) => {
    renderAt({ pathname: '/admin/people/1', state: { back } });

    expect(screen.getByRole('link', { name: 'Volver a personas' }))
      .toHaveAttribute('href', '/admin/people');
  });
});

describe('safePath', () => {
  it.each([
    ['/admin/people?q=a', '/admin/people?q=a'],
    ['//evil.example', '/'],
    ['/\\evil.example', '/'],
    ['https://evil.example', '/'],
    ['admin', '/'],
    [undefined, '/'],
    [42, '/'],
  ])('%j -> %s', (value, expected) => {
    expect(safePath(value)).toBe(expected);
  });
});
