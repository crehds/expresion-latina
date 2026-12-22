import { fetchAuthSettings } from '../shared/backend/client';
import createServices from './createServices';

// The real reader would call the network; the wiring is what this file checks.
vi.mock('../shared/backend/client', async (importOriginal) => ({
  ...(await importOriginal()),
  fetchAuthSettings: vi.fn(async () => ({ external: { google: true } })),
}));

describe('createServices', () => {
  it('builds the auth, the membership, the attendance and the catalog adapters from the lazy client getter', () => {
    const getClient = vi.fn();

    const services = createServices(getClient);

    expect(Object.keys(services)).toEqual([
      'auth',
      'membership',
      'attendance',
      'catalog',
      'genresAdmin',
      'holidaysAdmin',
      'teachersAdmin',
      'coursesAdmin',
      'rentalsAdmin',
      'peopleAdmin',
      'myPerson',
      'mySubscriptions',
      'subscriptionsAdmin',
      'courseAttendance',
      'singleClassesAdmin',
      'singleClassSignUp',
      'mySingleClasses',
      'siteContentAdmin',
      'news',
      'newsAdmin',
      'teacherPaymentsAdmin',
      'panelAdmin',
    ]);
    expect(typeof services.genresAdmin.create).toBe('function');
    expect(typeof services.holidaysAdmin.add).toBe('function');
    expect(typeof services.teachersAdmin.replaceGenres).toBe('function');
    expect(typeof services.coursesAdmin.saveSlots).toBe('function');
    expect(typeof services.coursesAdmin.cancelClassDate).toBe('function');
    expect(typeof services.auth.getSession).toBe('function');
    expect(typeof services.auth.signOut).toBe('function');
    expect(typeof services.membership.searchMembers).toBe('function');
    expect(typeof services.membership.listPeriods).toBe('function');
    expect(typeof services.attendance.listOwnConfirmations).toBe('function');
    expect(typeof services.attendance.confirm).toBe('function');
    expect(typeof services.attendance.cancel).toBe('function');
    expect(typeof services.catalog.loadCatalog).toBe('function');
    expect(typeof services.peopleAdmin.search).toBe('function');
    expect(typeof services.myPerson.setMarketing).toBe('function');
    expect(typeof services.mySubscriptions.requestCourse).toBe('function');
    expect(typeof services.subscriptionsAdmin.confirm).toBe('function');
    expect(typeof services.courseAttendance.markAbsence).toBe('function');
    expect(typeof services.courseAttendance.roster).toBe('function');
    expect(typeof services.teacherPaymentsAdmin.addPayment).toBe('function');
  });

  it('does not load the client while building the services', () => {
    const getClient = vi.fn();

    createServices(getClient);

    expect(getClient).not.toHaveBeenCalled();
  });

  it('reads the public catalog without the client, so supabase-js never loads for it', async () => {
    const getClient = vi.fn();

    await createServices(getClient).catalog.loadCatalog();

    expect(getClient).not.toHaveBeenCalled();
  });

  it('hands the getter to the adapter, which calls it when a method runs', async () => {
    const client = { auth: { getSession: async () => ({ data: { session: null }, error: null }) } };
    const getClient = vi.fn(async () => client);

    const result = await createServices(getClient).auth.getSession();

    expect(getClient).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: true, data: null });
  });

  it('hands the getter to the membership adapter too, which calls it when a method runs', async () => {
    const client = { rpc: vi.fn(async () => ({ data: [], error: null })) };
    const getClient = vi.fn(async () => client);

    const result = await createServices(getClient).membership.searchMembers('ana');

    expect(getClient).toHaveBeenCalledTimes(1);
    expect(client.rpc).toHaveBeenCalledWith('admin_search_members', { q: 'ana', lim: 50 });
    expect(result).toEqual({ ok: true, data: [] });
  });

  it('hands the getter to the new adapters, which call it when a method runs', async () => {
    const client = { rpc: vi.fn(async () => ({ data: [], error: null })) };
    const getClient = vi.fn(async () => client);
    const services = createServices(getClient);

    expect(await services.peopleAdmin.search('ana')).toEqual({ ok: true, data: [] });
    expect(await services.subscriptionsAdmin.list()).toEqual({ ok: true, data: [] });
    expect(client.rpc).toHaveBeenCalledWith('admin_search_people', { q: 'ana', lim: 50 });
    expect(client.rpc).toHaveBeenCalledWith('admin_list_subscriptions', { p_status: null, p_person_id: null });
    expect(getClient).toHaveBeenCalledTimes(2);
  });

  it('hands the adapter the shared settings reader, so it can tell which providers are on', async () => {
    const getClient = vi.fn();

    const result = await createServices(getClient).auth.getProviders();

    expect(fetchAuthSettings).toHaveBeenCalledTimes(1);
    expect(result).toEqual({ ok: true, data: { google: true } });
    expect(getClient).not.toHaveBeenCalled();
  });
});
