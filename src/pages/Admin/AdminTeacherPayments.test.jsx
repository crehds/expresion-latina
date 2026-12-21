import {
  fireEvent, render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import BackendContext from '../../shared/backend/BackendContext';
import AdminTeacherPayments from './AdminTeacherPayments';

// Today in Lima is Monday 2026-12-21 (noon there).
const NOW = new Date('2026-12-21T17:00:00Z');

const CATALOG = {
  teachers: [
    { id: 'val', name: 'Valeria Montoya', position: 1 },
    { id: 'cam', name: 'Camila Torres', position: 2 },
    { id: 'pau', name: 'Paula Guerrero', position: 3 },
  ],
  genres: [{ id: 'salsa', name: 'Salsa' }],
  courses: [{ id: 'c1', genre_id: 'salsa', level: 'Principiantes' }],
};

const taught = (teacherId, date, extra = {}) => ({
  kind: 'course', courseId: 'c1', singleClassId: null, className: null, teacherId, titularId: null, replacementReason: null, date, startsAt: '19:00', endsAt: '20:00', originalDate: null, ...extra,
});
const DECEMBER = [
  taught('val', '2026-12-02'),
  taught('val', '2026-12-19', { originalDate: '2026-12-16' }),
  taught('cam', '2026-12-14', { titularId: 'val', replacementReason: { party: 'teacher', label: 'Personal', detail: 'Viaja a un congreso.' } }),
  taught('val', '2026-12-12', {
    kind: 'single', courseId: null, singleClassId: 's1', className: 'Taller de giros', startsAt: '19:00', endsAt: '21:00',
  }),
];
const PAID = {
  id: 'p1', teacherId: 'val', month: '2026-12-01', amount: 120, method: 'cash', paidOn: '2026-12-14', note: 'Adelanto',
};

const ok = (data = null) => ({ ok: true, data });

function renderPage(admin = {}) {
  const payments = [PAID];
  const teacherPaymentsAdmin = {
    listTaughtClasses: vi.fn(async ({ from }) => ok(from === '2026-12-01' ? DECEMBER : [])),
    listPayments: vi.fn(async (month) => ok(month === '2026-12' ? [...payments] : [])),
    addPayment: vi.fn(async (fields) => {
      payments.push({ ...fields, id: 'p2', month: `${fields.month}-01` });
      return ok();
    }),
    removePayment: vi.fn(async (id) => {
      payments.splice(payments.findIndex((p) => p.id === id), 1);
      return ok();
    }),
    ...admin,
  };
  const catalog = { loadCatalog: vi.fn(async () => ok(CATALOG)) };
  const services = { teacherPaymentsAdmin, catalog };
  render(
    <BackendContext.Provider value={{ enabled: true, services }}>
      <AdminTeacherPayments />
    </BackendContext.Provider>,
  );
  return teacherPaymentsAdmin;
}

const table = () => screen.findByRole('table', {
  name: 'Clases dictadas y pagos de diciembre, por profesor',
});
const cells = (row) => within(row).getAllByRole('cell').map((cell) => (
  cell.textContent.replace(/\u00a0/g, ' ')
));
const openValeria = async (user) => {
  await user.click(await screen.findByRole('button', { name: 'Abrir clases y pagos de Valeria Montoya' }));
  return screen.getByRole('dialog', { name: 'Pagos a Valeria Montoya' });
};

describe('AdminTeacherPayments', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(NOW);
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.stubGlobal('matchMedia', (query) => ({
      matches: query === '(min-width: 900px)', addEventListener() {}, removeEventListener() {},
    }));
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.confirm.mockRestore();
  });

  it('lists the month by teacher, with the replacement, single hours, paid and total', async () => {
    renderPage();
    const view = await table();

    const rows = within(view).getAllByRole('row');
    expect(within(rows[1]).getByRole('rowheader')).toHaveTextContent('Valeria Montoya');
    expect(cells(rows[1])).toEqual(['2', '1 clase · 2 h', 'S/ 120.00', 'Abrir']);
    expect(cells(rows[2])).toEqual(['11 en reemplazo', 'Ninguna', 'Sin pagos', 'Abrir']);
    expect(cells(rows[3])).toEqual(['3', '1 clase · 2 h', 'S/ 120.00', '']);
    expect(within(rows[3]).getByRole('rowheader')).toHaveTextContent('Total de diciembre');
    expect(screen.getByText('Hasta hoy, lunes 21 de diciembre. Solo clases ya terminadas.')).toBeInTheDocument();
  });

  it('folds the teachers with nothing, who can still be opened', async () => {
    const user = userEvent.setup();
    renderPage();
    const fold = await screen.findByRole('button', { name: '1 profesor sin clases ni pagos' });
    expect(screen.queryByText('Paula Guerrero')).not.toBeInTheDocument();

    await user.click(fold);
    await user.click(screen.getByRole('button', { name: 'Abrir clases y pagos de Paula Guerrero' }));

    expect(screen.getByRole('dialog', { name: 'Pagos a Paula Guerrero' })).toBeInTheDocument();
  });

  it('shows the panel with the classes, the postponed one, and those that do not count', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openValeria(user);

    const dates = within(dialog).getByRole('list', { name: 'Fechas de Salsa · Principiantes en diciembre' });
    expect(within(dates).getAllByRole('listitem').map((li) => li.textContent)).toEqual(['Mié 2', 'Sáb 19']);
    expect(within(dialog).getByText('Sábado 19: era la del miércoles 16')).toBeInTheDocument();
    expect(within(dialog).getByText('Sáb 12, 19:00 a 21:00')).toBeInTheDocument();
    const not = within(dialog).getByRole('list', { name: 'Clases que no cuentan' });
    expect(not).toHaveTextContent('Lun 14ReemplazoLa dictó Camila TorresMotivo del profesor: personal. Viaja a un congreso.');
    expect(within(dialog).getByText('Clases de Valeria que dictó otra persona. Cuentan para quien las dictó.')).toBeInTheDocument();
  });

  it('names the titular on a class taken as a replacement', async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(await screen.findByRole('button', { name: 'Abrir clases y pagos de Camila Torres' }));

    expect(screen.getByText('Titular: Valeria Montoya')).toBeInTheDocument();
  });

  it('records a payment with exactly what was typed and refreshes both', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    const dialog = await openValeria(user);
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('');
    expect(within(dialog).getByText('Lo que acordaste. El sistema no lo calcula.')).toBeInTheDocument();

    await user.type(within(dialog).getByLabelText('Monto'), '80,50');
    expect(within(dialog).getByText('Quedará pagado: S/ 200.50')).toBeInTheDocument();
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(admin.addPayment).toHaveBeenCalledWith({
      teacherId: 'val', month: '2026-12', amount: 80.5, method: 'cash', paidOn: '2026-12-21', note: null,
    });
    expect(await within(dialog).findByText('Pagado: S/ 200.50')).toBeInTheDocument();
    expect(cells(within(await table()).getAllByRole('row')[1])[2]).toBe('S/ 200.50');
  });

  it('empties the form after saving, also when someone else deleted a payment meanwhile', async () => {
    const user = userEvent.setup();
    let payments = [PAID];
    renderPage({
      listPayments: vi.fn(async () => ok(payments)),
      addPayment: vi.fn(async (fields) => {
        payments = [{ ...fields, id: 'p2', month: '2026-12-01' }];
        return ok();
      }),
    });
    const dialog = await openValeria(user);
    await user.type(within(dialog).getByLabelText('Monto'), '80');
    await user.type(within(dialog).getByLabelText('Nota (opcional)'), 'Extra');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(await within(dialog).findByText('Pagado: S/ 80.00')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('');
    expect(within(dialog).getByLabelText('Nota (opcional)')).toHaveValue('');
  });

  it('keeps a payment being typed when another one is deleted', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openValeria(user);
    await user.type(within(dialog).getByLabelText('Monto'), '80');

    await user.click(within(dialog).getByRole('button', { name: 'Eliminar pago del 14 dic 2026' }));

    expect(await within(dialog).findByText('Todavía no hay pagos.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('80');
  });

  it('refuses an amount it cannot read and a missing date', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    const dialog = await openValeria(user);
    const amount = within(dialog).getByLabelText('Monto');

    await ['0', '1,200', '1.234'].reduce(async (previous, typed) => {
      await previous;
      await user.clear(amount);
      await user.type(amount, typed);
      await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));
      expect(within(dialog).getByRole('alert'))
        .toHaveTextContent('Escribe un monto mayor que cero, sin separador de miles. Ejemplo: 1200.50.');
    }, Promise.resolve());

    await user.clear(amount);
    await user.type(amount, '10');
    fireEvent.change(within(dialog).getByLabelText('Fecha'), { target: { value: '' } });
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));
    expect(within(dialog).getByRole('alert')).toHaveTextContent('Elige una fecha válida para el pago.');
    expect(admin.addPayment).not.toHaveBeenCalled();
  });

  it('keeps what was typed when saving fails', async () => {
    const user = userEvent.setup();
    renderPage({ addPayment: vi.fn(async () => ({ ok: false, code: 'INVALID' })) });
    const dialog = await openValeria(user);

    await user.type(within(dialog).getByLabelText('Monto'), '10');
    await user.type(within(dialog).getByLabelText('Nota (opcional)'), 'Extra');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(await within(dialog).findByRole('alert')).toHaveTextContent('No pudimos registrar ese pago. Revisa el monto y la fecha.');
    expect(within(dialog).getByLabelText('Monto')).toHaveValue('10');
    expect(within(dialog).getByLabelText('Nota (opcional)')).toHaveValue('Extra');
  });

  it('deletes a payment only after confirming, then refreshes both', async () => {
    const user = userEvent.setup();
    const admin = renderPage();
    const dialog = await openValeria(user);
    const remove = within(dialog).getByRole('button', { name: 'Eliminar pago del 14 dic 2026' });

    window.confirm.mockReturnValueOnce(false);
    await user.click(remove);
    expect(admin.removePayment).not.toHaveBeenCalled();

    await user.click(remove);
    expect(admin.removePayment).toHaveBeenCalledWith('p1');
    expect(window.confirm).toHaveBeenLastCalledWith('¿Eliminar este pago?');
    expect(await within(dialog).findByText('Todavía no hay pagos.')).toBeInTheDocument();
    expect(cells(within(await table()).getAllByRole('row')[1])[2]).toBe('Sin pagos');
  });

  it('takes away a payment that someone else already deleted, and says so', async () => {
    const user = userEvent.setup();
    const listPayments = vi.fn(async () => ok([])).mockResolvedValueOnce(ok([PAID]));
    renderPage({ listPayments, removePayment: vi.fn(async () => ({ ok: false, code: 'NOT_FOUND' })) });
    const dialog = await openValeria(user);

    await user.click(within(dialog).getByRole('button', { name: 'Eliminar pago del 14 dic 2026' }));

    expect(await within(dialog).findByText('Todavía no hay pagos.')).toBeInTheDocument();
    expect(within(dialog).getByRole('alert')).toHaveTextContent('No encontramos ese registro.');
  });

  it('shows a saved payment once when the reload fails and is retried', async () => {
    const user = userEvent.setup();
    const saved = [];
    let reads = 0;
    renderPage({
      listPayments: vi.fn(async () => {
        reads += 1;
        return reads === 2 ? { ok: false, code: 'NETWORK' } : ok([...saved]);
      }),
      addPayment: vi.fn(async (fields) => {
        saved.push({ ...fields, id: 'p2', month: '2026-12-01' });
        return ok();
      }),
    });
    const dialog = await openValeria(user);
    await user.type(within(dialog).getByLabelText('Monto'), '80');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    await user.click(await within(dialog).findByRole('button', { name: 'Reintentar' }));

    expect(await within(dialog).findByText('Pagado: S/ 80.00')).toBeInTheDocument();
    expect(within(dialog).getAllByRole('button', { name: /^Eliminar pago/ })).toHaveLength(1);
  });

  it('lists two classes of a course moved to the same day apart', async () => {
    const user = userEvent.setup();
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {});
    renderPage({
      listTaughtClasses: vi.fn(async () => ok([
        taught('val', '2026-12-19', { originalDate: '2026-12-16', startsAt: '10:00', endsAt: '11:00' }),
        taught('val', '2026-12-19', { originalDate: '2026-12-17', startsAt: '12:00', endsAt: '13:00' }),
      ])),
    });
    const dialog = await openValeria(user);

    expect(within(dialog).getByText('Sábado 19: era la del miércoles 16')).toBeInTheDocument();
    expect(within(dialog).getByText('Sábado 19: era la del jueves 17')).toBeInTheDocument();
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });

  it('changes the month of the panel alone, starting from the one of the list', async () => {
    const user = userEvent.setup();
    renderPage();
    const dialog = await openValeria(user);
    expect(within(dialog).getByRole('radio', { name: 'Diciembre 2026' })).toBeChecked();

    await user.click(within(dialog).getByRole('radio', { name: 'Noviembre 2026' }));

    expect(await within(dialog).findByText('Registrar un pago de noviembre')).toBeInTheDocument();
    expect(within(dialog).getByText('Del 1 al 30 de noviembre.')).toBeInTheDocument();
    expect(await table()).toHaveTextContent('S/ 120.00');

    await user.click(within(dialog).getAllByRole('button', { name: 'Cerrar' })[0]);
    const reopened = await openValeria(user);
    expect(within(reopened).getByRole('radio', { name: 'Diciembre 2026' })).toBeChecked();
    expect(within(reopened).getByText('Registrar un pago de diciembre')).toBeInTheDocument();
  });

  it('records a payment in the month of the panel, and leaves the list in its own', async () => {
    const user = userEvent.setup();
    const byMonth = { '2026-11': [], '2026-12': [PAID] };
    const admin = renderPage({
      listPayments: vi.fn(async (month) => ok([...byMonth[month]])),
      addPayment: vi.fn(async (fields) => {
        byMonth[fields.month].push({ ...fields, id: 'p2', month: `${fields.month}-01` });
        return ok();
      }),
    });
    const dialog = await openValeria(user);
    await user.click(within(dialog).getByRole('radio', { name: 'Noviembre 2026' }));
    await user.type(await within(dialog).findByLabelText('Monto'), '80');
    await user.click(within(dialog).getByRole('button', { name: 'Registrar pago' }));

    expect(await within(dialog).findByText('Pagado: S/ 80.00')).toBeInTheDocument();
    expect(admin.addPayment).toHaveBeenCalledWith(expect.objectContaining({ teacherId: 'val', month: '2026-11' }));
    expect(cells(within(await table()).getAllByRole('row')[1])[2]).toBe('S/ 120.00');
  });

  it('ignores a late answer for a month the admin already left', async () => {
    const user = userEvent.setup();
    let release;
    const late = new Promise((resolve) => { release = resolve; });
    renderPage({
      listPayments: vi.fn((month) => (month === '2026-11' ? late : Promise.resolve(ok([PAID])))),
    });
    await table();

    await user.click(screen.getByRole('radio', { name: 'Noviembre 2026' }));
    expect(screen.queryByRole('table')).not.toBeInTheDocument();
    await user.click(screen.getByRole('radio', { name: 'Diciembre 2026' }));
    await table();
    release(ok([{ ...PAID, amount: 999 }]));
    await waitFor(async () => expect(await table()).toHaveTextContent('S/ 120.00'));

    expect(screen.queryByRole('table', { name: /noviembre/ })).not.toBeInTheDocument();
    expect(screen.queryByText(/999/)).not.toBeInTheDocument();
  });

  it('says a load failed and reads again on retry', async () => {
    const user = userEvent.setup();
    const listPayments = vi.fn(async () => ok([])).mockResolvedValueOnce({ ok: false, code: 'NETWORK' });
    renderPage({ listPayments });

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los pagos a profesores. Inténtalo de nuevo.');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));

    expect(await table()).toBeInTheDocument();
  });
});
