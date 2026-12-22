import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import BackendContext from '../../shared/backend/BackendContext';
import AdminVideos from './AdminVideos';

const video = (id, title, fields = {}) => ({
  id, title, assetKey: null, youtubeId: 'AbCdEf12345', genreId: null, teacherId: null, position: 1, ...fields,
});
const FILE = video('v1', 'Cómo llegar', { assetKey: 'como_llegar.mp4', youtubeId: null });
const SALSA = video('v2', 'Figuras en pareja', { genreId: 'salsa', position: 2 });
const ANA = video('v3', 'Ana en el festival', { teacherId: 'ana', position: 3 });
const LOST_GENRE = video('v4', 'Clase de tango', { genreId: 'tango', position: 4 });
const LOST_TEACHER = video('v5', 'Luis en vivo', { teacherId: 'luis', position: 7 });
const VIDEOS = [FILE, SALSA, ANA, LOST_GENRE, LOST_TEACHER];
const DONE = { ok: true, data: null };

function renderPage({ videos = VIDEOS, content = {}, admin = {} } = {}) {
  const writes = {
    create: vi.fn(async () => DONE),
    update: vi.fn(async () => DONE),
    remove: vi.fn(async () => DONE),
    ...admin,
  };
  const value = {
    status: 'ready',
    videos,
    genres: [{ id: 'salsa', name: 'Salsa' }, { id: 'bachata', name: 'Bachata' }],
    teachers: [{ id: 'ana', name: 'Ana Ruiz' }],
    retry: vi.fn(async () => {}),
    ...content,
  };
  const services = { siteContentAdmin: { videos: writes } };
  const page = (current) => (
    <BackendContext.Provider value={{ enabled: true, services }}>
      <ContentContext.Provider value={current}>
        <AdminVideos />
      </ContentContext.Provider>
    </BackendContext.Provider>
  );
  const { rerender } = render(page(value));
  const show = (changes) => rerender(page({ ...value, ...changes }));
  return { ...writes, retry: value.retry, show };
}

const list = () => screen.getByRole('list', { name: 'Lista de videos' });
const openNew = async (user) => {
  await user.click(screen.getByRole('button', { name: 'Nuevo video' }));
  return screen.getByRole('dialog', { name: 'Nuevo video' });
};
const openEdit = async (user, title) => {
  await user.click(screen.getByRole('button', { name: `Editar el video ${title}` }));
  return screen.getByRole('dialog', { name: 'Editar video' });
};

describe('AdminVideos', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

  it('lists each video with where it shows, its position and where it comes from', () => {
    renderPage();

    const page = screen.getByRole('region', { name: 'Videos' });
    expect(within(page).getByText('Se ven en la página de cada género y en el perfil de cada profesor, ordenados por posición.')).toBeInTheDocument();
    expect(within(list()).getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'Cómo llegarToda la academia · Posición 1Archivo del sitioEditarEliminar',
      'Figuras en parejaGénero: Salsa · Posición 2YouTubeEditarEliminar',
      'Ana en el festivalProfesor: Ana Ruiz · Posición 3YouTubeEditarEliminar',
      'Clase de tangoNo se muestra: su género ya no existe · Posición 4YouTubeEditarEliminar',
      'Luis en vivoNo se muestra: su profesor ya no existe · Posición 7YouTubeEditarEliminar',
    ]);
  });

  it('adds a YouTube video to a teacher\'s profile, after the last one', async () => {
    const user = userEvent.setup();
    const { create, retry } = renderPage();
    const panel = await openNew(user);

    expect(within(panel).getByLabelText('Posición')).toHaveValue('8');
    expect(within(panel).getByLabelText('Se muestra en')).toHaveAccessibleDescription('Sale en los géneros que todavía no tienen videos propios.');
    await user.type(within(panel).getByLabelText('Título'), ' Bachata en pareja ');
    await user.type(within(panel).getByLabelText('Enlace de YouTube'), 'https://www.youtube.com/watch?v=BcDeFg23456&t=3');
    await user.selectOptions(within(panel).getByLabelText('Se muestra en'), 'Ana Ruiz');
    expect(within(panel).getByLabelText('Se muestra en')).toHaveAccessibleDescription('Sale en el perfil de este profesor.');
    await user.click(within(panel).getByRole('button', { name: 'Agregar video' }));

    expect(create).toHaveBeenCalledWith({
      title: 'Bachata en pareja', youtubeId: 'BcDeFg23456', genreId: null, teacherId: 'ana', position: 8,
    });
    expect(retry).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('moves a video to another genre and position', async () => {
    const user = userEvent.setup();
    const { update } = renderPage();
    const panel = await openEdit(user, 'Figuras en pareja');

    expect(within(panel).getByLabelText('Enlace de YouTube')).toHaveValue('https://youtu.be/AbCdEf12345');
    await user.selectOptions(within(panel).getByLabelText('Se muestra en'), 'Bachata');
    expect(within(panel).getByLabelText('Se muestra en')).toHaveAccessibleDescription('Sale en la página de este género.');
    await user.clear(within(panel).getByLabelText('Posición'));
    await user.type(within(panel).getByLabelText('Posición'), '1');
    await user.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

    expect(update).toHaveBeenCalledWith('v2', {
      title: 'Figuras en pareja', youtubeId: 'AbCdEf12345', genreId: 'bachata', teacherId: null, position: 1,
    });
  });

  it('says a file of the site cannot be changed for another, and keeps it', async () => {
    const user = userEvent.setup();
    const { update } = renderPage();
    const panel = await openEdit(user, 'Cómo llegar');

    expect(within(panel).queryByLabelText('Enlace de YouTube')).not.toBeInTheDocument();
    expect(within(panel).getByText('Este video es un archivo del sitio. Para cambiarlo por otro, agrega uno de YouTube y elimina este.')).toBeInTheDocument();
    await user.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

    expect(update).toHaveBeenCalledWith('v1', expect.objectContaining({ youtubeId: null, genreId: null }));
  });

  it('keeps the place of a video whose genre is gone until another is chosen', async () => {
    const user = userEvent.setup();
    const { update } = renderPage();
    const panel = await openEdit(user, 'Clase de tango');

    expect(within(panel).getByLabelText('Se muestra en')).toHaveDisplayValue('Un género que ya no existe');
    await user.click(within(panel).getByRole('button', { name: 'Guardar cambios' }));

    expect(update).toHaveBeenCalledWith('v4', expect.objectContaining({ genreId: 'tango', teacherId: null }));
  });

  it.each([
    ['', 'https://youtu.be/BcDeFg23456', '1', 'Escribe el título.'],
    ['Salsa', 'https://example.test/v', '1', 'Pega el enlace de un video de YouTube, por ejemplo https://youtu.be/…'],
    ['Salsa', 'https://youtu.be/BcDeFg23456', '-1', 'La posición debe ser un número entero de 0 en adelante.'],
  ])('refuses the title "%s", the link "%s" and the position "%s"', async (title, link, position, message) => {
    const user = userEvent.setup();
    const { create } = renderPage();
    const panel = await openNew(user);

    if (title) await user.type(within(panel).getByLabelText('Título'), title);
    await user.type(within(panel).getByLabelText('Enlace de YouTube'), link);
    await user.clear(within(panel).getByLabelText('Posición'));
    await user.type(within(panel).getByLabelText('Posición'), position);
    await user.click(within(panel).getByRole('button', { name: 'Agregar video' }));

    expect(within(panel).getByRole('alert')).toHaveTextContent(message);
    expect(create).not.toHaveBeenCalled();
  });

  it('removes a video after a confirmation, which warns about a file of the site', async () => {
    const user = userEvent.setup();
    const { remove, retry } = renderPage();

    window.confirm.mockReturnValueOnce(false);
    await user.click(screen.getByRole('button', { name: 'Eliminar el video Figuras en pareja' }));
    expect(window.confirm).toHaveBeenLastCalledWith('¿Eliminar el video "Figuras en pareja"?');
    expect(remove).not.toHaveBeenCalled();

    await user.click(screen.getByRole('button', { name: 'Eliminar el video Cómo llegar' }));
    expect(window.confirm).toHaveBeenLastCalledWith('¿Eliminar el video "Cómo llegar"? Es un archivo del sitio: no podrás volver a agregarlo desde aquí.');
    expect(remove).toHaveBeenCalledWith('v1');
    expect(retry).toHaveBeenCalledTimes(1);
  });

  it('says a removal was refused', async () => {
    const user = userEvent.setup();
    renderPage({ admin: { remove: async () => ({ ok: false, code: 'NOT_FOUND' }) } });

    await user.click(screen.getByRole('button', { name: 'Eliminar el video Figuras en pareja' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos esos datos.');
  });

  // The video may have been added: the list is read again, and a retry could repeat it.
  it('keeps the form when the answer to a save was lost, and reads the list again', async () => {
    const user = userEvent.setup();
    const { retry } = renderPage({ admin: { create: async () => ({ ok: false, code: 'NETWORK' }) } });
    const panel = await openNew(user);

    await user.type(within(panel).getByLabelText('Título'), 'Salsa');
    await user.type(within(panel).getByLabelText('Enlace de YouTube'), 'https://youtu.be/BcDeFg23456');
    await user.click(within(panel).getByRole('button', { name: 'Agregar video' }));

    expect(await within(panel).findByRole('alert')).toHaveTextContent('No pudimos confirmar si se guardó. Revisa la lista antes de intentarlo de nuevo.');
    expect(within(panel).getByLabelText('Título')).toHaveValue('Salsa');
    expect(retry).toHaveBeenCalledTimes(1);
  });

  // Otherwise the panel would turn into a new video with the values of the lost one.
  it('closes the panel when the video being edited is gone from the list', async () => {
    const user = userEvent.setup();
    const { show } = renderPage();
    await openEdit(user, 'Figuras en pareja');

    show({ videos: [FILE] });

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos esos datos.');
  });

  it('says there are no videos yet', () => {
    renderPage({ videos: [] });

    expect(within(list()).getByText('Todavía no hay videos.')).toBeInTheDocument();
  });

  it('waits for the videos, or offers to read them again', async () => {
    const user = userEvent.setup();
    const { retry, show } = renderPage({ content: { status: 'loading', videos: undefined } });
    expect(screen.getByText('Cargando los videos…')).toBeInTheDocument();

    show({ status: 'error', videos: undefined });
    expect(screen.getByText('No pudimos cargar los videos. Inténtalo de nuevo.')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    expect(retry).toHaveBeenCalledTimes(1);
  });
});
