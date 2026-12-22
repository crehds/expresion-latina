import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import BackendContext from '../../shared/backend/BackendContext';
import AdminReviews from './AdminReviews';

const LUCIA = {
  id: 'r1', author: 'Lucía R.', text: 'Llegué sin saber dar un paso.', source: 'Instagram', sourceUrl: 'https://www.instagram.com/p/abc', position: 1,
};
const ANA = {
  id: 'r2', author: 'Ana P.', text: 'El ambiente es lo mejor.', source: null, sourceUrl: null, position: 3,
};
const DONE = { ok: true, data: null };

function renderPage({ reviews = [LUCIA, ANA] } = {}) {
  const writes = {
    create: vi.fn(async () => DONE),
    update: vi.fn(async () => DONE),
    remove: vi.fn(async () => DONE),
  };
  const services = { siteContentAdmin: { reviews: writes } };
  const retry = vi.fn(async () => {});
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <ContentContext.Provider value={{ status: 'ready', reviews, retry }}>
        <AdminReviews />
      </ContentContext.Provider>
    </BackendContext.Provider>,
  );
  return { ...writes, retry };
}

const list = () => screen.getByRole('list', { name: 'Lista de reseñas' });
const openNew = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Nueva reseña' }));
  return within(screen.getByRole('dialog', { name: 'Nueva reseña' }));
};

describe('AdminReviews', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

  it('lists each review with who wrote it, where and its position', () => {
    renderPage();

    expect(within(screen.getByRole('region', { name: 'Reseñas' })).getByText('Salen en el inicio, en Lo que dicen. Si no hay ninguna, esa sección no aparece.')).toBeInTheDocument();
    expect(within(list()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'Lucía R.Llegué sin saber dar un paso.Instagram · Posición 1EditarEliminar',
      'Ana P.El ambiente es lo mejor.Posición 3EditarEliminar',
    ]);
  });

  it('adds a review after the last one, with only its name and words', async () => {
    const user = userEvent.setup();
    const { create, retry } = renderPage();
    const panel = await openNew(user);

    expect(panel.getByLabelText('Nombre')).toHaveAccessibleDescription('Se publica tal como lo escribas. Usa solo opiniones de personas que estén de acuerdo.');
    await user.type(panel.getByLabelText('Nombre'), ' Marco T. ');
    await user.type(panel.getByLabelText('Opinión'), ' Buena música. ');
    await user.click(panel.getByRole('button', { name: 'Agregar reseña' }));

    expect(create).toHaveBeenCalledWith({
      author: 'Marco T.', text: 'Buena música.', source: null, sourceUrl: null, position: 4,
    });
    expect(retry).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('changes where a review was left', async () => {
    const user = userEvent.setup();
    const { update } = renderPage();
    await user.click(screen.getByRole('button', { name: 'Editar la reseña de Ana P.' }));
    const panel = within(screen.getByRole('dialog', { name: 'Editar reseña' }));

    await user.type(panel.getByLabelText('Dónde la dejó (opcional)'), 'Google');
    await user.type(panel.getByLabelText('Enlace a la opinión (opcional)'), 'https://maps.app.goo.gl/abc');
    await user.click(panel.getByRole('button', { name: 'Guardar cambios' }));

    expect(update).toHaveBeenCalledWith('r2', {
      author: 'Ana P.', text: 'El ambiente es lo mejor.', source: 'Google', sourceUrl: 'https://maps.app.goo.gl/abc', position: 3,
    });
  });

  // The database refuses the same links (site_content.test.sql).
  it.each([
    ['', 'Bien', '', 'Escribe el nombre.'],
    ['Ana', '', '', 'Escribe la opinión.'],
    ['Ana', 'Bien', 'http://www.instagram.com/p/a', 'El enlace tiene que ser de Instagram, Facebook, Google o TikTok y empezar con https://'],
    ['Ana', 'Bien', 'https://www.instagram.com@evil.test/', 'El enlace tiene que ser de Instagram, Facebook, Google o TikTok y empezar con https://'],
    ['Ana', 'Bien', 'https://evil.test/instagram.com/', 'El enlace tiene que ser de Instagram, Facebook, Google o TikTok y empezar con https://'],
  ])('refuses the name "%s", the words "%s" and the link "%s"', async (author, text, link, message) => {
    const user = userEvent.setup();
    const { create } = renderPage();
    const panel = await openNew(user);

    if (author) await user.type(panel.getByLabelText('Nombre'), author);
    if (text) await user.type(panel.getByLabelText('Opinión'), text);
    if (link) await user.type(panel.getByLabelText('Enlace a la opinión (opcional)'), link);
    await user.click(panel.getByRole('button', { name: 'Agregar reseña' }));

    expect(panel.getByRole('alert')).toHaveTextContent(message);
    expect(create).not.toHaveBeenCalled();
  });

  it('removes a review after a confirmation', async () => {
    const user = userEvent.setup();
    const { remove } = renderPage();

    await user.click(screen.getByRole('button', { name: 'Eliminar la reseña de Lucía R.' }));

    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar la reseña de Lucía R.?');
    expect(remove).toHaveBeenCalledWith('r1');
  });

  it('says there are no reviews yet', () => {
    renderPage({ reviews: [] });

    expect(within(list()).getByText('Todavía no hay reseñas.')).toBeInTheDocument();
  });
});
