import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import BackendContext from '../../shared/backend/BackendContext';
import AdminStudio from './AdminStudio';

const MAP = 'https://www.google.com/maps/embed?pb=!1m18';
const STUDIO = {
  name: 'Academia',
  address: 'Av. Uno 1',
  city: 'Lima',
  country: 'Perú',
  whatsapp: '+51 960 507 583',
  email: null,
  social: { facebook: 'https://www.facebook.com/a', instagram: null },
  mapEmbedUrl: MAP,
};

function renderPage({ content = {}, updateStudio = async () => ({ ok: true, data: null }) } = {}) {
  const services = { siteContentAdmin: { updateStudio: vi.fn(updateStudio) } };
  const value = {
    status: 'ready', studio: STUDIO, retry: vi.fn(async () => {}), ...content,
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <ContentContext.Provider value={value}>
        <AdminStudio />
      </ContentContext.Provider>
    </BackendContext.Provider>,
  );
  return { updateStudio: services.siteContentAdmin.updateStudio, retry: value.retry };
}

const save = (user) => user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
const retype = async (user, label, text) => {
  await user.clear(screen.getByLabelText(label));
  await user.type(screen.getByLabelText(label), text);
};

describe('AdminStudio', () => {
  it('shows what the site shows, in the cards of the mockup', () => {
    renderPage();

    const page = screen.getByRole('region', { name: 'Datos del estudio' });
    expect(within(page).getByText('Salen en el inicio, en Contacto y al pie del sitio. Lo que dejes vacío no se muestra.')).toBeInTheDocument();
    expect(within(page).getAllByRole('heading', { level: 3 }).map((title) => title.textContent))
      .toEqual(['Academia', 'Dirección', 'Contacto', 'Redes']);
    const values = ['Nombre', 'Dirección', 'Ciudad', 'País', 'Mapa de Google', 'WhatsApp', 'Correo', 'Facebook', 'Instagram']
      .map((label) => within(page).getByLabelText(label, { selector: 'input, textarea' }).value);
    expect(values).toEqual(['Academia', 'Av. Uno 1', 'Lima', 'Perú', MAP, '+51 960 507 583', '', 'https://www.facebook.com/a', '']);
  });

  it('saves the row, reads the site again and says so until something changes', async () => {
    const user = userEvent.setup();
    const { updateStudio, retry } = renderPage();

    await retype(user, 'Ciudad', 'Cusco');
    await user.clear(screen.getByLabelText('Facebook'));
    await save(user);

    expect(updateStudio).toHaveBeenCalledWith({
      name: 'Academia', address: 'Av. Uno 1', city: 'Cusco', country: 'Perú', whatsapp: '+51960507583', email: null, facebookUrl: null, instagramUrl: null, mapEmbedUrl: MAP,
    });
    expect(retry).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole('status')).toHaveTextContent('Cambios guardados. Ya se ven en el sitio.');

    await user.type(screen.getByLabelText('Ciudad'), 'x');
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });

  it('names each wrong field and sends nothing', async () => {
    const user = userEvent.setup();
    const { updateStudio } = renderPage();

    await user.clear(screen.getByLabelText('Nombre'));
    await retype(user, 'WhatsApp', '123');
    await retype(user, 'Correo', 'hola');
    await retype(user, 'Facebook', 'facebook.com/a');
    await retype(user, 'Instagram', 'http://instagram.com/a');
    await retype(user, 'Mapa de Google', 'https://maps.app.goo.gl/abc');
    await save(user);

    expect(updateStudio).not.toHaveBeenCalled();
    expect(screen.getByLabelText('Nombre')).toHaveAccessibleDescription('Escribe el nombre de la academia.');
    expect(screen.getByLabelText('WhatsApp')).toHaveAccessibleDescription(expect.stringContaining('Escribe el número con el código del país, por ejemplo +51 987 654 321.'));
    expect(screen.getByLabelText('Correo')).toHaveAccessibleDescription('Escribe un correo completo, por ejemplo hola@academia.com');
    expect(screen.getByLabelText('Facebook')).toHaveAccessibleDescription('El enlace tiene que ser de Facebook y empezar con https://');
    expect(screen.getByLabelText('Instagram')).toHaveAccessibleDescription('El enlace tiene que ser de Instagram y empezar con https://');
    expect(screen.getByLabelText('Mapa de Google')).toHaveAccessibleDescription(expect.stringContaining('Eso no es un mapa de Google para incorporar.'));
    expect(screen.getByLabelText('Mapa de Google')).toHaveAttribute('aria-invalid', 'true');
  });

  it('keeps what was typed when the save fails', async () => {
    const user = userEvent.setup();
    const { retry } = renderPage({ updateStudio: async () => ({ ok: false, code: 'NETWORK' }) });

    await retype(user, 'Ciudad', 'Cusco');
    await save(user);

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos guardar el cambio. Inténtalo de nuevo.');
    expect(screen.getByLabelText('Ciudad')).toHaveValue('Cusco');
    expect(retry).not.toHaveBeenCalled();
  });

  it('waits for the data', () => {
    renderPage({ content: { status: 'loading', studio: undefined } });
    expect(screen.getByRole('status')).toHaveTextContent('Cargando los datos…');
  });

  it('offers to read the data again when it did not load', async () => {
    const user = userEvent.setup();
    const { retry } = renderPage({ content: { status: 'error', studio: undefined } });

    expect(screen.getByText('No pudimos cargar los datos. Inténtalo de nuevo.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
