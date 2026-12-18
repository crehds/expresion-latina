import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import BackendContext from '../../shared/backend/BackendContext';
import AdminNews from './AdminNews';

// Today in Lima is 2026-12-01 (noon there).
const NOW = new Date('2026-12-01T17:00:00Z');

const poster = (id, description, showFrom, showUntil) => ({
  id, imagePath: `${id}.jpg`, url: `https://cdn.test/news/${id}.jpg`, description, showFrom, showUntil,
});
const SCHEDULED = poster('n3', 'Afiche de la inscripción de enero.', '2026-12-14', null);
const SUMMER = poster('n1', 'Afiche de las clases de verano.', '2026-11-23', '2026-12-15');
const PARTY = poster('n2', 'Afiche de la fiesta de fin de año.', '2026-11-25', '2026-12-19');
const WORKSHOP = poster('n4', 'Afiche del taller de salsa.', '2026-11-07', '2026-11-15');
// As the adapter returns them: newest start first.
const NEWS = [SCHEDULED, PARTY, SUMMER, WORKSHOP];

const PNG = () => new File(['x'], 'afiche.png', { type: 'image/png' });

function renderPage({ admin = {}, news = NEWS } = {}) {
  const services = {
    newsAdmin: {
      list: vi.fn(async () => ({ ok: true, data: news })),
      create: vi.fn(async () => ({ ok: true, data: null })),
      update: vi.fn(async () => ({ ok: true, data: null })),
      remove: vi.fn(async () => ({ ok: true, data: null })),
      ...admin,
    },
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <AdminNews />
    </BackendContext.Provider>,
  );
  return services;
}

const list = () => screen.getByRole('list', { name: 'Lista de novedades' });
const rows = () => within(list()).getAllByRole('listitem').map((row) => row.textContent);
const setDate = (label, value) => (
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
);
const line = () => screen.getByRole('status');

describe('AdminNews', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });

  afterEach(() => {
    vi.useRealTimers();
    window.confirm.mockRestore();
  });

  it('is a section with a level 2 heading and the lead of the mockup', async () => {
    renderPage();

    const section = await screen.findByRole('region', { name: 'Novedades' });
    expect(within(section).getByRole('heading', { level: 2, name: 'Novedades' })).toBeInTheDocument();
    expect(within(section).getByText('La página de inicio muestra las novedades visibles. Si no hay ninguna, la sección Novedades no aparece.'))
      .toBeInTheDocument();
  });

  it('lists the visible and the scheduled posters, by start date, with their dates and state', async () => {
    renderPage();
    await screen.findByText(SUMMER.description);

    expect(rows()).toEqual([
      `${SUMMER.description}Del 23 de noviembre al 15 de diciembre de 2026Visible`
        + 'EditarEliminar',
      `${PARTY.description}Del 25 de noviembre al 19 de diciembre de 2026Visible`
        + 'EditarEliminar',
      `${SCHEDULED.description}Desde el 14 de diciembre de 2026, sin fecha finalProgramada`
        + 'EditarEliminar',
    ]);
    expect(list().querySelector('img')).toHaveAttribute('src', SUMMER.url);
  });

  it('shows the expired posters under "Vencidas"', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('radio', { name: 'Vencidas' }));

    expect(rows()).toEqual([
      `${WORKSHOP.description}Del 7 al 15 de noviembre de 2026VencidaEditarEliminar`,
    ]);
  });

  it('says so when there is no visible or scheduled poster', async () => {
    renderPage({ news: [WORKSHOP] });

    expect(await screen.findByText('No hay novedades visibles ni programadas. La sección Novedades no aparece en la página de inicio.'))
      .toBeInTheDocument();
  });

  it('says so when there is no expired poster', async () => {
    const user = userEvent.setup();
    renderPage({ news: [SUMMER] });
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('radio', { name: 'Vencidas' }));

    expect(screen.getByText('No hay novedades vencidas.')).toBeInTheDocument();
  });

  it('offers to try again when the posters cannot be loaded', async () => {
    const user = userEvent.setup();
    const failingOnce = vi.fn()
      .mockResolvedValueOnce({ ok: false, code: 'NETWORK' })
      .mockResolvedValueOnce({ ok: true, data: NEWS });
    renderPage({ admin: { list: failingOnce } });

    await user.click(await screen.findByRole('button', { name: 'Reintentar' }));

    expect(await screen.findByText(SUMMER.description)).toBeInTheDocument();
  });

  it('creates a poster from a file, its description and its dates, telling when it will show', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: 'Nueva novedad' }));
    const panel = screen.getByRole('dialog', { name: 'Nueva novedad' });
    expect(within(panel).getByText('Arrastra el afiche aquí o elige un archivo')).toBeInTheDocument();
    expect(screen.getByLabelText('Mostrar desde')).toHaveValue('2026-12-01');
    expect(line()).toHaveTextContent(
      'Se mostrará en la página de inicio desde el 1 de diciembre de 2026 y seguirá hasta que la elimines. Hoy ya se ve.',
    );
    const file = PNG();
    await user.upload(screen.getByLabelText('Afiche'), file);
    await user.type(screen.getByLabelText('Descripción del afiche (opcional)'), ' Afiche del verano. ');
    setDate('Mostrar desde', '2026-12-14');
    expect(line()).toHaveTextContent('Se mostrará en la página de inicio desde el 14 de diciembre de 2026 y seguirá hasta que la elimines. Todavía no se ve.');
    await user.click(screen.getByRole('button', { name: 'Crear novedad' }));

    expect(services.newsAdmin.create).toHaveBeenCalledWith({
      file, description: 'Afiche del verano.', showFrom: '2026-12-14', showUntil: '',
    });
    expect(services.newsAdmin.list).toHaveBeenCalledTimes(2);
  });

  it('takes a poster dropped on the drop area', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: 'Nueva novedad' }));
    const file = PNG();
    fireEvent.drop(screen.getByText('Arrastra el afiche aquí o elige un archivo'), { dataTransfer: { files: [file] } });
    await user.type(screen.getByLabelText('Descripción del afiche (opcional)'), 'Verano');
    setDate('Mostrar desde', '2026-12-01');
    await user.click(screen.getByRole('button', { name: 'Crear novedad' }));

    expect(services.newsAdmin.create).toHaveBeenCalledWith(expect.objectContaining({ file }));
  });

  it.each([
    ['no poster', null, 'Verano', '2026-12-01', '', 'Elige el afiche.'],
    ['a PDF', new File(['x'], 'a.pdf', { type: 'application/pdf' }), 'Verano', '2026-12-01', '', 'El afiche tiene que ser una imagen JPG, PNG o WebP.'],
    ['a poster over 5 MB', new File([new Uint8Array(5 * 1024 * 1024 + 1)], 'big.png', { type: 'image/png' }), 'Verano', '2026-12-01', '', 'El afiche pesa más de 5 MB. Elige uno más liviano.'],
    ['a description over 500 characters', PNG(), 'x'.repeat(501), '2026-12-01', '', 'La descripción admite hasta 500 caracteres.'],
    ['no start date', PNG(), 'Verano', '', '', 'Elige desde qué día se mostrará la novedad.'],
    ['an end before the start', PNG(), 'Verano', '2026-12-10', '2026-12-09', 'La fecha final no puede ser antes de la inicial.'],
  ])('refuses %s without writing', async (_label, file, description, from, to, message) => {
    // A browser's file picker can show every file: the form checks the type itself.
    const user = userEvent.setup({ applyAccept: false });
    const services = renderPage();
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: 'Nueva novedad' }));
    if (file) await user.upload(screen.getByLabelText('Afiche'), file);
    fireEvent.change(screen.getByLabelText('Descripción del afiche (opcional)'), { target: { value: description } });
    setDate('Mostrar desde', from);
    setDate('Mostrar hasta (opcional)', to);
    await user.click(screen.getByRole('button', { name: 'Crear novedad' }));

    expect(screen.getByRole('alert')).toHaveTextContent(message);
    expect(services.newsAdmin.create).not.toHaveBeenCalled();
  });

  it('creates a poster without a description, from today', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: 'Nueva novedad' }));
    const file = PNG();
    await user.upload(screen.getByLabelText('Afiche'), file);
    await user.type(screen.getByLabelText('Descripción del afiche (opcional)'), '   ');
    await user.click(screen.getByRole('button', { name: 'Crear novedad' }));

    expect(services.newsAdmin.create).toHaveBeenCalledWith({
      file, description: null, showFrom: '2026-12-01', showUntil: '',
    });
  });

  it('names a poster without a description by its dates', async () => {
    const user = userEvent.setup();
    const unnamed = poster('n5', null, '2026-11-20', null);
    const onlyUnnamed = vi.fn(async () => ({ ok: true, data: [unnamed] }));
    const services = renderPage({ admin: { list: onlyUnnamed } });
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);

    expect(await screen.findByText('Sin descripción')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Eliminar la novedad: Desde el 20 de noviembre de 2026, sin fecha final' }));
    expect(confirm).toHaveBeenCalledWith('¿Eliminar la novedad "Desde el 20 de noviembre de 2026, sin fecha final"? También se borra su afiche.');
    expect(services.newsAdmin.remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Editar la novedad: Desde el 20 de noviembre de 2026, sin fecha final' }));
    expect(screen.getByLabelText('Descripción del afiche (opcional)')).toHaveValue('');
    expect(screen.getByLabelText('Mostrar desde')).toHaveValue('2026-11-20');
  });

  it('warns about an end before the start under the dates', async () => {
    const user = userEvent.setup();
    renderPage();
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: 'Nueva novedad' }));
    setDate('Mostrar desde', '2026-12-10');
    setDate('Mostrar hasta (opcional)', '2026-12-09');

    expect(line()).toHaveTextContent('La fecha final no puede ser antes de la inicial.');
    expect(line()).toHaveClass('news-form__line--warning');
  });

  it('edits a poster: keeps its image unless another is chosen', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: `Editar la novedad: ${PARTY.description}` }));
    const panel = screen.getByRole('dialog', { name: 'Editar novedad' });
    expect(within(panel).getByText('Afiche actual. Sube otro si quieres cambiarlo.')).toBeInTheDocument();
    expect(screen.getByLabelText('Descripción del afiche (opcional)')).toHaveValue(PARTY.description);
    expect(screen.getByLabelText('Mostrar desde')).toHaveValue('2026-11-25');
    expect(screen.getByLabelText('Mostrar hasta (opcional)')).toHaveValue('2026-12-19');
    expect(line()).toHaveTextContent('Se mostrará en la página de inicio desde el 25 de noviembre de 2026 hasta el 19 de diciembre de 2026. Hoy ya se ve.');
    setDate('Mostrar hasta (opcional)', '2026-12-31');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(services.newsAdmin.update).toHaveBeenCalledWith(PARTY, {
      file: null, description: PARTY.description, showFrom: '2026-11-25', showUntil: '2026-12-31',
    });
    await waitFor(() => expect(services.newsAdmin.list).toHaveBeenCalledTimes(2));
  });

  it('keeps the form open with the message when saving fails', async () => {
    const user = userEvent.setup();
    renderPage({ admin: { update: vi.fn(async () => ({ ok: false, code: 'NOT_FOUND' })) } });
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: `Editar la novedad: ${PARTY.description}` }));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos esa novedad. Puede que otra persona la haya cambiado o que tu sesión haya vencido. Recarga la página.');
    expect(screen.getByRole('dialog', { name: 'Editar novedad' })).toBeInTheDocument();
  });

  it.each(['NETWORK', 'UNKNOWN'])('reloads the list and warns before a retry when a %s failure leaves the save unconfirmed', async (code) => {
    const user = userEvent.setup();
    const services = renderPage({ admin: { create: vi.fn(async () => ({ ok: false, code })) } });
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: 'Nueva novedad' }));
    await user.upload(screen.getByLabelText('Afiche'), PNG());
    await user.type(screen.getByLabelText('Descripción del afiche (opcional)'), 'Verano');
    setDate('Mostrar desde', '2026-12-01');
    await user.click(screen.getByRole('button', { name: 'Crear novedad' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos confirmar si se guardó. Revisa la lista antes de intentarlo de nuevo.');
    expect(services.newsAdmin.list).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('dialog', { name: 'Nueva novedad' })).toBeInTheDocument();
  });

  it('closes the panel and says so when an unconfirmed edit reloads a list without the poster', async () => {
    const user = userEvent.setup();
    const lists = vi.fn()
      .mockResolvedValueOnce({ ok: true, data: NEWS })
      .mockResolvedValueOnce({ ok: true, data: NEWS.filter((item) => item !== PARTY) });
    const services = renderPage({ admin: { list: lists, update: vi.fn(async () => ({ ok: false, code: 'NETWORK' })) } });
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: `Editar la novedad: ${PARTY.description}` }));
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos esa novedad.');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(services.newsAdmin.create).not.toHaveBeenCalled();
  });

  it('asks before deleting a poster, and deletes it when the admin says yes', async () => {
    const user = userEvent.setup();
    const services = renderPage();
    await screen.findByText(SUMMER.description);

    window.confirm.mockReturnValueOnce(false);
    await user.click(screen.getByRole('button', { name: `Eliminar la novedad: ${SUMMER.description}` }));
    expect(window.confirm).toHaveBeenCalledWith(`¿Eliminar la novedad "${SUMMER.description}"? También se borra su afiche.`);
    expect(services.newsAdmin.remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: `Eliminar la novedad: ${SUMMER.description}` }));
    expect(services.newsAdmin.remove).toHaveBeenCalledWith(SUMMER);
    await waitFor(() => expect(services.newsAdmin.list).toHaveBeenCalledTimes(2));
  });

  it('says so when a delete fails', async () => {
    const user = userEvent.setup();
    renderPage({ admin: { remove: vi.fn(async () => ({ ok: false, code: 'NETWORK' })) } });
    await screen.findByText(SUMMER.description);

    await user.click(screen.getByRole('button', { name: `Eliminar la novedad: ${SUMMER.description}` }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos guardar el cambio. Inténtalo de nuevo.');
  });
});
