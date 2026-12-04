import { readFileSync } from 'node:fs';
import { render, screen, within } from '@testing-library/react';

import Card from './Card';

describe('Card', () => {
  it('is a region named by its level 3 title, holding its content', () => {
    render(<Card title="Datos"><p>Contenido</p></Card>);
    const card = screen.getByRole('region', { name: 'Datos' });
    expect(within(card).getByRole('heading', { level: 3, name: 'Datos' })).toBeInTheDocument();
    expect(within(card).getByText('Contenido')).toBeInTheDocument();
  });

  it('puts the footer actions inside the card, after its content', () => {
    render(<Card title="Datos" footer={<button type="submit">Guardar cambios</button>}><p>Contenido</p></Card>);
    const card = screen.getByRole('region', { name: 'Datos' });
    const button = within(card).getByRole('button', { name: 'Guardar cambios' });
    const content = within(card).getByText('Contenido');
    const order = [...card.querySelectorAll('p, button')];
    expect(order.indexOf(content)).toBeLessThan(order.indexOf(button));
  });

  it('renders no footer without actions', () => {
    const { container } = render(<Card title="Resumen"><p>Contenido</p></Card>);
    expect(container.querySelector('footer')).toBeNull();
  });
});

describe('Card styles', () => {
  // jsdom applies no CSS: the footer is set apart from the content so its button
  // reads as acting on this card only (odd/tasks/admin-polish S3, S8).
  it('draws a bordered box and a separated footer', () => {
    const css = readFileSync('src/components/Card/css/card.css', 'utf8');
    expect(css).toMatch(/\.card\s*\{[^}]*border:\s*1px solid var\(--surface-border\)/);
    expect(css).toMatch(/\.card__footer\s*\{[^}]*border-top:\s*1px solid var\(--surface-border\)/);
  });
});
