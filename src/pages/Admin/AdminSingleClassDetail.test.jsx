import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {
  MemoryRouter, Route, Routes, useLocation,
} from 'react-router-dom';

import { AdminBarContext } from '../../components/AdminPage/AdminBar';
import BackendContext from '../../shared/backend/BackendContext';
import AdminSingleClassDetail from './AdminSingleClassDetail';

const ok = (data = null) => ({ ok: true, data });

const CATALOG = {
  genres: [{ id: 'salsa', name: 'Salsa' }],
  teachers: [{ id: 't-1', name: 'Valeria Montoya Ríos' }],
  holidays: [],
  rooms: [{ id: 'sala-1', name: 'Salón principal' }],
  // Wednesdays 20:00.
  cycleSlots: [{
    id: 'l-1', cycle_id: 'y-1', weekday: 3, starts_at: '20:00:00', ends_at: '21:30:00',
  }],
  classCancellations: [{
    id: 'x-1', course_id: 'k-1', date: '2026-12-16', starts_at: '20:00:00',
  }],
  classPostponements: [],
};
const KLASS = {
  id: 'c-1',
  name: 'Taller de giros de salsa',
  genreId: 'salsa',
  genreName: 'Salsa',
  teacherId: 't-1',
  teacherName: 'Valeria Montoya Ríos',
  day: '2026-12-12',
  startsAt: '19:00',
  endsAt: '21:00',
  price: 35,
  places: 20,
  taken: 18,
  confirmed: 12,
  pending: 6,
  cancelledAt: null,
  cancelReason: null,
  postponements: [],
  owed: 0,
};
const HEALTH = { party: 'teacher', label: 'Salud', detail: 'Se lesionó la rodilla.' };
const DECEMBER = {
  id: 'y-1', courseId: 'k-1', startsOn: '2026-12-01', endsOn: '2026-12-31', monthlyPrice: 100,
};
const REASONS = [
  { id: 'teacher-health', party: 'teacher', label: 'Salud' },
  { id: 'academy-maintenance', party: 'academy', label: 'Mantenimiento del local' },
  { id: 'other', party: 'other', label: 'Otro' },
];
const signup = (id, fullName, status, extra = {}) => ({
  subscriptionId: `s-${id}`,
  personId: `p-${id}`,
  fullName,
  hasAccount: false,
  contact: `${id}@example.test`,
  kind: 'email',
  status,
  possibleDuplicate: false,
  absent: false,
  amount: 35,
  paid: status === 'confirmed' ? 35 : 0,
  createdAt: '2026-12-02T15:00:00Z',
  ...extra,
});
const SIGNUPS = [
  signup('b', 'Bruno Salas Vidal', 'confirmed', { hasAccount: true }),
  signup('r', 'Rosa Huamán Torres', 'confirmed'),
  signup('a', 'Ana Quispe', 'pending', { possibleDuplicate: true }),
  signup('l', 'Lucía Paredes Ñahui', 'pending', { contact: '+51934567890', kind: 'phone' }),
];

function PersonStub() {
  const { state } = useLocation();
  return <p data-testid="person-state">{JSON.stringify(state?.back ?? null)}</p>;
}

function setup({
  admin = {}, subscriptions = {}, courses = {}, now = '2026-12-03T15:00:00Z', bar = null,
} = {}) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(now));
  const singleClassesAdmin = {
    get: vi.fn(async () => ok(KLASS)),
    signups: vi.fn(async () => ok(SIGNUPS)),
    clashes: vi.fn(async () => ok([])),
    save: vi.fn(async () => ok({ id: 'c-1' })),
    markAbsence: vi.fn(async () => ok()),
    clearAbsence: vi.fn(async () => ok()),
    cancel: vi.fn(async () => ok()),
    restore: vi.fn(async () => ok()),
    postpone: vi.fn(async () => ok()),
    ...admin,
  };
  const coursesAdmin = {
    listChangeReasons: vi.fn(async () => ok(REASONS)),
    listAgreements: vi.fn(async () => ok([])),
    listCourses: vi.fn(async () => ok([{
      id: 'k-1', genreId: 'salsa', level: 'Principiantes', roomId: 'sala-1', endsOn: null,
    }])),
    listCycles: vi.fn(async () => ok([DECEMBER])),
    recordSignupAgreement: vi.fn(async () => ok({ id: 'g-1' })),
    removeAgreement: vi.fn(async () => ok()),
    ...courses,
  };
  const subscriptionsAdmin = {
    confirm: vi.fn(async () => ok()),
    reject: vi.fn(async () => ok()),
    ...subscriptions,
  };
  const services = {
    singleClassesAdmin,
    subscriptionsAdmin,
    coursesAdmin,
    catalog: { loadCatalog: vi.fn(async () => ok(CATALOG)) },
  };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <MemoryRouter initialEntries={['/admin/single-classes/c-1']}>
        <AdminBarContext.Provider value={bar}>
          <Routes>
            <Route path="/admin/single-classes/:classId" element={<AdminSingleClassDetail />} />
            <Route path="/admin/people/:personId" element={<PersonStub />} />
            <Route path="/admin/people/:personId/merge" element={<PersonStub />} />
          </Routes>
        </AdminBarContext.Provider>
      </MemoryRouter>
    </BackendContext.Provider>,
  );
  return { singleClassesAdmin, subscriptionsAdmin, coursesAdmin };
}

afterEach(() => { vi.useRealTimers(); });

// Only Date is faked, so the clock of the class holds while the user types.
const click = (element) => userEvent.click(element);

describe('AdminSingleClassDetail before the class', () => {
  it('says the places left, the counts and the sign-ups', async () => {
    setup();
    expect(await screen.findByText('Quedan 2 lugares')).toBeInTheDocument();
    expect(screen.getByText('18 de 20 lugares ocupados · 12 confirmadas · 6 pendientes')).toBeInTheDocument();
    expect(screen.getByText('Faltan 9 días')).toBeInTheDocument();
    expect(screen.getByText('Todas 4 · Pendientes 2 · Confirmadas 2')).toBeInTheDocument();
    expect(screen.getByText('+51 934 567 890')).toBeInTheDocument();
    expect(screen.getAllByText('Posible duplicado')).toHaveLength(1);
  });

  it('sends the possible duplicate to the merge page with this class as the way back', async () => {
    setup();
    const link = await screen.findByRole('link', { name: 'Revisar el posible duplicado de Ana Quispe' });
    expect(link).toHaveAttribute('href', '/admin/people/p-a/merge');
    await click(link);
    expect(JSON.parse(screen.getByTestId('person-state').textContent)).toEqual({
      to: '/admin/single-classes/c-1', label: 'Volver a la clase suelta',
    });
  });

  it('rejects a pending sign-up and shows the place free at once', async () => {
    const { singleClassesAdmin, subscriptionsAdmin } = setup();
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Rechazar la inscripción de Ana Quispe' }));
    const dialog = await screen.findByRole('dialog', { name: 'Rechazar inscripción' });
    expect(subscriptionsAdmin.listDetails).toBeUndefined();
    singleClassesAdmin.get.mockResolvedValue(ok({ ...KLASS, taken: 17, pending: 5 }));
    singleClassesAdmin.signups.mockResolvedValue(ok(SIGNUPS.map((s) => (
      s.subscriptionId === 's-a' ? { ...s, status: 'rejected' } : s
    ))));
    await click(within(dialog).getByRole('button', { name: 'Rechazar inscripción' }));
    expect(subscriptionsAdmin.reject).toHaveBeenCalledWith('s-a', '');
    expect(await screen.findByText('Quedan 3 lugares')).toBeInTheDocument();
    expect(screen.getByText(
      'Rechazaste la inscripción de Ana Quispe: su lugar quedó libre y se suma a los que quedan.',
    )).toBeInTheDocument();
    expect(screen.getByText('Su lugar quedó libre')).toBeInTheDocument();
  });

  it('opens the confirm panel of the same Inscripciones for a pending sign-up', async () => {
    setup();
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Confirmar el pago de Ana Quispe' }));
    const dialog = await screen.findByRole('dialog', { name: 'Confirmar inscripción' });
    expect(within(dialog).getByText('Taller de giros de salsa')).toBeInTheDocument();
  });

  it('edits the class in the same panel, filled in', async () => {
    const { singleClassesAdmin } = setup();
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Editar' }));
    await waitFor(() => expect(screen.getByRole('form', { name: 'Editar clase suelta' })).toBeInTheDocument());
    expect(screen.getByLabelText('Nombre de la clase')).toHaveValue('Taller de giros de salsa');
    await click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(singleClassesAdmin.save).toHaveBeenCalledWith(expect.objectContaining({
      id: 'c-1', genreId: 'salsa', teacherId: 't-1', price: 35, places: 20,
    }));
  });
});

describe('AdminSingleClassDetail: cancelling a class', () => {
  const openCancel = async () => {
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Anular clase' }));
    return screen.findByRole('form', { name: 'Anular clase' });
  };
  const send = (form, name) => click(within(form).getByRole('button', { name }));
  const pickReason = async (form, name) => {
    await within(form).findByRole('option', { name });
    await userEvent.selectOptions(within(form).getByLabelText('Motivo'), name);
  };

  it('says who it affects, asks for the reason and cancels', async () => {
    const { singleClassesAdmin } = setup();
    const form = await openCancel();
    expect(screen.getByText('Taller de giros de salsa · sábado 12 de diciembre, 19:00 a 21:00')).toBeInTheDocument();
    expect(within(form).getByText('2 personas pagaron. Después de anularla, registra lo que acuerdes con cada una: otra clase, clases sin costo, un descuento o la devolución.')).toBeInTheDocument();
    expect(within(form).getByText('2 personas no pagaron. Solo ven el aviso en su cuenta y en el enlace de la clase.')).toBeInTheDocument();
    expect(within(form).getByText('La clase deja de recibir inscripciones y el salón queda libre a esa hora. Puedes restaurarla mientras no haya acuerdos registrados.')).toBeInTheDocument();

    await within(form).findByRole('option', { name: 'Salud' });
    await send(form, 'Anular clase');
    expect(within(form).getByText('Elige un motivo.')).toBeInTheDocument();
    expect(singleClassesAdmin.cancel).not.toHaveBeenCalled();

    await pickReason(form, 'Salud');
    await userEvent.type(within(form).getByLabelText('Detalle (opcional)'), ' Se lesionó la rodilla. ');
    singleClassesAdmin.get.mockResolvedValue(ok({
      ...KLASS, cancelledAt: '2026-12-03T15:00:00Z', cancelReason: HEALTH, owed: 2,
    }));
    await send(form, 'Anular clase');
    expect(singleClassesAdmin.cancel).toHaveBeenCalledWith('c-1', { reasonId: 'teacher-health', detail: 'Se lesionó la rodilla.' });
    expect(await screen.findByText('Anulada')).toBeInTheDocument();
  });

  it('says that a class with absences cannot be cancelled', async () => {
    setup({ admin: { cancel: vi.fn(async () => ({ ok: false, code: 'IN_USE' })) } });
    const form = await openCancel();
    await pickReason(form, 'Salud');
    await send(form, 'Anular clase');
    expect(await within(form).findByRole('alert')).toHaveTextContent('Esta clase tiene faltas marcadas: quítalas antes de anularla o postergarla.');
  });

  it('shows a cancelled class with its reason, what is owed and only "Restaurar"', async () => {
    setup({
      admin: {
        get: vi.fn(async () => ok({
          ...KLASS, cancelledAt: '2026-12-03T15:00:00Z', cancelReason: HEALTH, owed: 2,
        })),
      },
    });
    expect(await screen.findByText('Anulada')).toBeInTheDocument();
    expect(screen.getByText('Motivo del profesor: salud. Se lesionó la rodilla.')).toBeInTheDocument();
    expect(screen.getByText('Faltan por registrar 2 acuerdos')).toBeInTheDocument();
    expect(screen.getByText('2 personas pagaron')).toBeInTheDocument();
    expect(screen.getByText('Las 2 que no pagaron solo ven el aviso en su cuenta y en el enlace de la clase. La clase ya no recibe inscripciones y el salón quedó libre a esa hora.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Restaurar' })).toBeInTheDocument();
    ['Editar', 'Postergar', 'Anular clase'].forEach((name) => {
      expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
    });
  });

  it('restores it, and says why it cannot', async () => {
    const { singleClassesAdmin } = setup({
      admin: {
        get: vi.fn(async () => ok({ ...KLASS, cancelledAt: '2026-12-03T15:00:00Z', cancelReason: HEALTH })),
        restore: vi.fn()
          .mockResolvedValueOnce({ ok: false, code: 'IN_USE' })
          .mockResolvedValueOnce({ ok: false, code: 'OVERLAP' })
          .mockResolvedValueOnce(ok()),
      },
    });
    const restore = () => screen.getByRole('button', { name: 'Restaurar' });
    await screen.findByText('Anulada');
    await click(restore());
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta clase tiene acuerdos registrados: quítalos antes de restaurarla.');
    await click(restore());
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('Otra clase o un alquiler ocupa ese horario: no se puede restaurar la clase.'));
    singleClassesAdmin.get.mockResolvedValue(ok(KLASS));
    await click(restore());
    expect(singleClassesAdmin.restore).toHaveBeenLastCalledWith('c-1');
    expect(await screen.findByText('Quedan 2 lugares')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});

describe('AdminSingleClassDetail: postponing a class', () => {
  const openPostpone = async () => {
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Postergar' }));
    const form = await screen.findByRole('form', { name: 'Postergar clase' });
    await within(form).findByRole('option', { name: 'Salud' });
    return form;
  };
  const fill = async (form) => {
    const field = (name, value) => {
      const input = within(form).getByLabelText(name);
      return userEvent.clear(input).then(() => userEvent.type(input, value));
    };
    await field('Nueva fecha', '2026-12-19');
    await field('Desde', '16:00');
    await field('Hasta', '18:00');
    await userEvent.selectOptions(within(form).getByLabelText('Motivo'), 'Mantenimiento del local');
  };
  const send = (form) => click(within(form).getByRole('button', { name: 'Postergar clase' }));
  const MOVED = {
    ...KLASS,
    day: '2026-12-19',
    startsAt: '16:00',
    endsAt: '18:00',
    postponements: [{
      day: '2026-12-12',
      startsAt: '19:00',
      endsAt: '21:00',
      reason: { party: 'academy', label: 'Mantenimiento del local', detail: null },
    }],
  };

  it('moves the class with its sign-ups, after asking the room', async () => {
    const { singleClassesAdmin } = setup();
    const form = await openPostpone();
    expect(within(form).getByText('Sigue en Salón principal.')).toBeInTheDocument();
    expect(within(form).getByText('Las 4 inscripciones y sus pagos pasan a la nueva fecha.')).toBeInTheDocument();
    expect(within(form).getByText('Si alguien que pagó no puede ir, registra después lo que acuerden: su lugar queda libre. El enlace de la clase avisa que cambió de fecha.')).toBeInTheDocument();
    await send(form);
    expect(within(form).getByText('Indica la nueva fecha.')).toBeInTheDocument();
    expect(singleClassesAdmin.postpone).not.toHaveBeenCalled();
    await fill(form);
    singleClassesAdmin.get.mockResolvedValue(ok(MOVED));
    await send(form);
    expect(singleClassesAdmin.clashes).toHaveBeenLastCalledWith({
      day: '2026-12-19', startsAt: '16:00', endsAt: '18:00', excludeId: 'c-1',
    });
    expect(singleClassesAdmin.postpone).toHaveBeenCalledWith('c-1', {
      day: '2026-12-19', startsAt: '16:00', endsAt: '18:00', reasonId: 'academy-maintenance', detail: null,
    });
    expect(await screen.findByText('Postergada')).toBeInTheDocument();
    expect(screen.getByText('Próxima')).toBeInTheDocument();
    expect(screen.getByText('Antes: sábado 12 de diciembre, 19:00 a 21:00 · Motivo de la academia: mantenimiento del local.')).toBeInTheDocument();
    expect(screen.getByText('Las inscripciones y sus pagos pasaron a la nueva fecha. Si alguien no puede ir, registra lo que acuerden: su lugar queda libre.')).toBeInTheDocument();
  });

  it('says what is in the way and does not move it', async () => {
    const { singleClassesAdmin } = setup({
      admin: {
        clashes: vi.fn(async () => ok([{
          kind: 'rental', label: 'Alquiler', startsAt: '17:00', endsAt: '19:00',
        }])),
      },
    });
    const form = await openPostpone();
    await fill(form);
    await send(form);
    expect(await within(form).findByRole('alert')).toHaveTextContent('Choca con un alquiler, de 17:00 a 19:00.');
    expect(singleClassesAdmin.postpone).not.toHaveBeenCalled();
  });

  it('says what is wrong with a date the academy refuses', async () => {
    setup({ admin: { postpone: vi.fn(async () => ({ ok: false, code: 'INVALID' })) } });
    const form = await openPostpone();
    await fill(form);
    await send(form);
    expect(await within(form).findByRole('alert')).toHaveTextContent('Revisa la fecha y las horas: no pueden ser las que ya tiene ni haber pasado, y van entre las 08:00 y las 22:30.');
  });

  it('keeps the date out of the edit panel once there are sign-ups', async () => {
    setup();
    await screen.findByText('Quedan 2 lugares');
    await click(screen.getByRole('button', { name: 'Editar' }));
    const form = await screen.findByRole('form', { name: 'Editar clase suelta' });
    ['Fecha', 'Hora de inicio', 'Hora de fin'].forEach((name) => {
      expect(within(form).getByLabelText(name)).toBeDisabled();
    });
    expect(within(form).getByText('Ya hay inscripciones: para cambiar la fecha o la hora usa «Postergar».')).toBeInTheDocument();
  });

  it('leaves the date open to edit while nobody signed up', async () => {
    setup({
      admin: {
        get: vi.fn(async () => ok({
          ...KLASS, taken: 0, confirmed: 0, pending: 0,
        })),
        signups: vi.fn(async () => ok([])),
      },
    });
    await click(await screen.findByRole('button', { name: 'Editar' }));
    const form = await screen.findByRole('form', { name: 'Editar clase suelta' });
    expect(within(form).getByLabelText('Fecha')).toBeEnabled();
  });
});

describe('AdminSingleClassDetail: agreements', () => {
  const CANCELLED = {
    ...KLASS, cancelledAt: '2026-12-03T15:00:00Z', cancelReason: HEALTH, owed: 1,
  };
  const MOVED = {
    ...KLASS,
    day: '2026-12-19',
    startsAt: '16:00',
    endsAt: '18:00',
    postponements: [{
      day: '2026-12-12', startsAt: '19:00', endsAt: '21:00', reason: { party: 'academy', label: 'Mantenimiento del local', detail: null },
    }],
  };
  const agreement = (extra) => ({
    id: 'g-1', signupId: 's-r', planId: null, kind: 'refund', amount: 35, method: 'transfer', refundedOn: '2026-12-08', note: 'Llamó por teléfono', ...extra,
  });
  const show = (klass, agreements, extra = {}) => setup({
    admin: { get: vi.fn(async () => ok(klass)) },
    courses: { listAgreements: vi.fn(async () => ok(agreements)) },
    ...extra,
  });
  const row = (name) => within(screen.getByRole('row', { name }));
  const open = async (name) => {
    await click(await screen.findByRole('button', { name }));
    return screen.findByRole('form', { name: 'Registrar acuerdo' });
  };

  it('says for each person of a cancelled class what was agreed or is still to agree', async () => {
    show(CANCELLED, [agreement()]);
    expect(await screen.findByText('Falta por registrar 1 acuerdo')).toBeInTheDocument();
    expect(screen.getByText('2 personas pagaron · 1 acuerdo registrado')).toBeInTheDocument();
    expect(screen.getByText('Todas 4 · Pendientes 2 · Confirmadas 2')).toBeInTheDocument();
    expect(row(/Bruno Salas Vidal/).getByText('Acuerdo por registrar')).toBeInTheDocument();
    expect(row(/Rosa Huamán Torres/).getByText('Devolución de S/ 35.00 por transferencia, el 8 de diciembre.')).toBeInTheDocument();
    expect(row(/Rosa Huamán Torres/).getByRole('button', { name: 'Cambiar el acuerdo con Rosa Huamán Torres' })).toHaveTextContent('Cambiar');
    expect(row(/Ana Quispe/).getByText('No pagó: solo ve el aviso')).toBeInTheDocument();
    expect(row(/Ana Quispe/).queryByRole('button', { name: /acuerdo/ })).not.toBeInTheDocument();
    expect(row(/Ana Quispe/).getByRole('button', { name: 'Confirmar el pago de Ana Quispe' })).toBeInTheDocument();
  });

  it('proposes to return what the person paid and records it for the sign-up', async () => {
    const { coursesAdmin } = show(CANCELLED, []);
    const form = await open('Registrar acuerdo con Bruno Salas Vidal');
    expect(screen.getByText('Bruno Salas Vidal · pagó S/ 35.00')).toBeInTheDocument();
    expect(screen.getByText('Por la clase anulada del sábado 12 de diciembre de 2026, 19:00.')).toBeInTheDocument();
    await click(within(form).getByRole('button', { name: /^Devolución/ }));
    expect(within(form).getByLabelText('Monto devuelto')).toHaveValue('35.00');
    expect(within(form).getByText('Es lo que pagó. Aparece en sus pagos como devolución.')).toBeInTheDocument();
    await userEvent.selectOptions(within(form).getByLabelText('Medio'), 'transfer');
    coursesAdmin.listAgreements.mockResolvedValue(ok([agreement({ signupId: 's-b' })]));
    await click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(coursesAdmin.recordSignupAgreement).toHaveBeenCalledWith({
      signupId: 's-b', kind: 'refund', amount: 35, method: 'transfer', refundedOn: '2026-12-03', note: null,
    });
    await waitFor(() => expect(row(/Bruno Salas Vidal/).getByText(/^Devolución de S\/ 35\.00/)).toBeInTheDocument());
  });

  it('returns no more than what the person paid', async () => {
    const { coursesAdmin } = show(CANCELLED, []);
    const form = await open('Registrar acuerdo con Bruno Salas Vidal');
    await click(within(form).getByRole('button', { name: /^Devolución/ }));
    const amount = within(form).getByLabelText('Monto devuelto');
    await userEvent.clear(amount);
    await userEvent.type(amount, '35.01');
    await click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(within(form).getByText('Puedes devolver hasta S/ 35.00.')).toBeInTheDocument();
    expect(coursesAdmin.recordSignupAgreement).not.toHaveBeenCalled();
    // A discount is not money that was paid.
    await click(within(form).getByRole('button', { name: /^Descuento/ }));
    await click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(coursesAdmin.recordSignupAgreement).toHaveBeenCalledWith({
      signupId: 's-b', kind: 'discount', note: null, amount: 35.01,
    });
  });

  it('returns nothing to someone whose payment was removed', async () => {
    const { coursesAdmin } = show(CANCELLED, [agreement()], {
      admin: {
        get: vi.fn(async () => ok(CANCELLED)),
        signups: vi.fn(async () => ok(SIGNUPS.map((s) => (
          s.subscriptionId === 's-r' ? { ...s, paid: 0 } : s
        )))),
      },
    });
    const form = await open('Cambiar el acuerdo con Rosa Huamán Torres');
    await click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(within(form).getByText('No hay un pago registrado que devolver.')).toBeInTheDocument();
    expect(coursesAdmin.recordSignupAgreement).not.toHaveBeenCalled();
  });

  it('lets the admin agree with someone confirmed without a payment, whom nobody owes one', async () => {
    const { coursesAdmin } = show({ ...CANCELLED, owed: 0 }, [], {
      admin: {
        get: vi.fn(async () => ok({ ...CANCELLED, owed: 0 })),
        signups: vi.fn(async () => ok(SIGNUPS.map((s) => (
          s.subscriptionId === 's-b' ? { ...s, paid: 0 } : s
        )))),
      },
    });
    const form = await open('Registrar acuerdo con Bruno Salas Vidal');
    expect(row(/Bruno Salas Vidal/).getByText('No pagó: solo ve el aviso')).toBeInTheDocument();
    expect(screen.getByText('Bruno Salas Vidal · no pagó')).toBeInTheDocument();
    await click(within(form).getByRole('button', { name: /^Descuento/ }));
    await userEvent.type(within(form).getByLabelText(/^Monto/), '10');
    await click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(coursesAdmin.recordSignupAgreement).toHaveBeenCalledWith({
      signupId: 's-b', kind: 'discount', note: null, amount: 10,
    });
  });

  it('offers a class of a course that still stands, and a discount for any course', async () => {
    const { coursesAdmin } = show(CANCELLED, []);
    const form = await open('Registrar acuerdo con Bruno Salas Vidal');
    expect(within(form).getByRole('button', { name: /^Va a otra clase/ })).toHaveAttribute('aria-pressed', 'true');
    const choice = within(form).getByRole('option', { name: /miércoles 9 de diciembre, 20:00/ });
    // The class of the 16th is cancelled.
    expect(within(form).queryByRole('option', { name: /miércoles 16 de diciembre/ })).not.toBeInTheDocument();
    await userEvent.selectOptions(within(form).getByLabelText('Clase'), choice);
    await click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(coursesAdmin.recordSignupAgreement).toHaveBeenCalledWith({
      signupId: 's-b', kind: 'makeup', note: null, compensation: { cycleId: 'y-1', firstClass: '2026-12-09', classCount: 1 },
    });
    const again = await open('Registrar acuerdo con Bruno Salas Vidal');
    await click(within(again).getByRole('button', { name: /^Descuento/ }));
    expect(within(again).getByText('Se descuenta cuando registres su próxima suscripción, a cualquier curso. Si no se inscribe, no se aplica.')).toBeInTheDocument();
  });

  it('changes an agreement, or removes it after asking', async () => {
    const { coursesAdmin } = show(CANCELLED, [agreement()], {
      courses: {
        listAgreements: vi.fn(async () => ok([agreement()])),
        removeAgreement: vi.fn()
          .mockResolvedValueOnce({ ok: false, code: 'IN_USE' })
          .mockResolvedValueOnce(ok()),
      },
    });
    const form = await open('Cambiar el acuerdo con Rosa Huamán Torres');
    expect(within(form).getByRole('button', { name: /^Devolución/ })).toHaveAttribute('aria-pressed', 'true');
    expect(within(form).getByLabelText('Nota interna (opcional)')).toHaveValue('Llamó por teléfono');
    await click(screen.getByRole('button', { name: 'Quitar acuerdo' }));
    const confirm = screen.getByRole('group', { name: 'Confirmar acuerdo' });
    expect(within(confirm).getByText('¿Quitar el acuerdo con Rosa Huamán Torres?')).toBeInTheDocument();
    await click(within(confirm).getByRole('button', { name: 'Quitar' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Esta compensación ya tiene faltas');
    coursesAdmin.listAgreements.mockResolvedValue(ok([]));
    await click(within(screen.getByRole('group', { name: 'Confirmar acuerdo' })).getByRole('button', { name: 'Quitar' }));
    expect(coursesAdmin.removeAgreement).toHaveBeenLastCalledWith('g-1');
    expect(await screen.findByRole('button', { name: 'Registrar acuerdo con Rosa Huamán Torres' })).toBeInTheDocument();
  });

  it('in a postponed class, says who does not go and that their place is free', async () => {
    show({ ...MOVED, taken: 17, confirmed: 11 }, [agreement({ kind: 'discount', method: null, refundedOn: null })]);
    expect(await screen.findByText('Todas 4 · Pendientes 2 · Confirmadas 1 · No van 1')).toBeInTheDocument();
    expect(row(/Rosa Huamán Torres/).getByText('No va')).toBeInTheDocument();
    expect(row(/Rosa Huamán Torres/).getByText('Descuento de S/ 35.00 en su próximo pago. Su lugar quedó libre.')).toBeInTheDocument();
    expect(screen.queryByText('Acuerdo por registrar')).not.toBeInTheDocument();
    await open('Registrar acuerdo con Bruno Salas Vidal');
    expect(screen.getByText('Por la clase del sábado 12, postergada al sábado 19 de diciembre de 2026, 16:00, a la que no puede ir. Su lugar queda libre.')).toBeInTheDocument();
  });

  it('keeps who did not go out of the attendance of a postponed class', async () => {
    show(MOVED, [agreement()], { now: '2026-12-20T03:00:00Z' });
    expect(await screen.findByText('Quién vino')).toBeInTheDocument();
    expect(screen.getByText('1 confirmada')).toBeInTheDocument();
    expect(row(/Rosa Huamán Torres/).getByText('No va')).toBeInTheDocument();
    expect(row(/Rosa Huamán Torres/).queryByRole('button', { name: /Marcar falta/ })).not.toBeInTheDocument();
    expect(row(/Bruno Salas Vidal/).getByRole('button', { name: 'Marcar falta de Bruno Salas Vidal' })).toBeInTheDocument();
    expect(row(/Bruno Salas Vidal/).getByRole('button', { name: 'Registrar acuerdo con Bruno Salas Vidal' })).toBeInTheDocument();
  });

  it('reads no agreements for a class that nothing happened to', async () => {
    const { coursesAdmin } = setup();
    await screen.findByText('Quedan 2 lugares');
    expect(coursesAdmin.listAgreements).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: /acuerdo/ })).not.toBeInTheDocument();
  });
});

describe('AdminSingleClassDetail after the class started', () => {
  const AFTER = '2026-12-13T03:00:00Z';
  const SIGNED = [
    ...SIGNUPS.slice(0, 2).map((s, i) => (i === 1 ? { ...s, absent: true } : s)),
    signup('a', 'Ana Quispe', 'expired'),
  ];

  it('shows who came, with the pending ones expired', async () => {
    setup({ now: AFTER, admin: { signups: vi.fn(async () => ok(SIGNED)) } });
    expect(await screen.findByText('Quién vino')).toBeInTheDocument();
    expect(screen.getByText('Ya ocurrió')).toBeInTheDocument();
    expect(screen.getByText('1 falta marcada')).toBeInTheDocument();
    expect(screen.getByText('1 inscripción pendiente venció al terminar la clase')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Marcar falta de Rosa Huamán Torres' }))
      .toHaveAttribute('aria-pressed', 'true');
    expect(screen.queryByText('Ana Quispe')).not.toBeInTheDocument();
  });

  it('marks and clears an absence', async () => {
    const { singleClassesAdmin } = setup({
      now: AFTER, admin: { signups: vi.fn(async () => ok(SIGNED)) },
    });
    await click(await screen.findByRole('button', { name: 'Marcar falta de Bruno Salas Vidal' }));
    expect(singleClassesAdmin.markAbsence).toHaveBeenCalledWith('s-b');
    await click(screen.getByRole('button', { name: 'Marcar falta de Rosa Huamán Torres' }));
    expect(singleClassesAdmin.clearAbsence).toHaveBeenCalledWith('s-r');
  });

  it('copies the names of the confirmed sign-ups', async () => {
    setup({ now: AFTER, admin: { signups: vi.fn(async () => ok(SIGNED)) } });
    const button = await screen.findByRole('button', { name: 'Copiar nombres' });
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
    await userEvent.click(button);
    expect(writeText).toHaveBeenCalledWith('Bruno Salas Vidal\nRosa Huamán Torres');
    expect(await screen.findByText('Nombres copiados')).toBeInTheDocument();
  });
});

// The admin frame's top bar on a phone (odd/tasks/d4-follow-ups S8), stood in for by a slot.
describe('AdminSingleClassDetail on a phone', () => {
  it('puts the way back, the name of the class and "Editar" in the top bar', async () => {
    const bar = document.body.appendChild(document.createElement('div'));
    setup({ bar });

    expect(await within(bar).findByRole('heading', { level: 1, name: 'Taller de giros de salsa' })).toBeInTheDocument();
    expect(within(bar).getByRole('link', { name: 'Volver a clases sueltas' })).toHaveAttribute('href', '/admin/single-classes');
    expect(within(bar).getByRole('button', { name: 'Editar' })).toBeInTheDocument();
    expect(screen.getAllByRole('link', { name: /Volver a clases sueltas/ })).toHaveLength(1);
    // The bar has room for one action: the others are in the page.
    expect(within(bar).queryByRole('button', { name: 'Postergar' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Postergar' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Anular clase' })).toBeInTheDocument();
  });
});
