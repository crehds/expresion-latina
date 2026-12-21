import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  FUTURE, RENTERS, fill, openNewRental, renderRentals, rental, repeating, set,
} from './AdminRentals.testUtils';

// Calendario: the room agenda, and the new rental form its "Nuevo alquiler" and free gaps open.
const setup = (overrides) => renderRentals('/admin/rentals', overrides);
// "Anular esa clase" asks for the reason first; the same button then cancels the class.
const cancelButton = (dialog) => within(dialog).getByRole('button', { name: 'Anular esa clase' });
const cancelWithReason = async (user, dialog) => {
  await user.click(cancelButton(dialog));
  await waitFor(() => expect(within(dialog).getByLabelText('Motivo')).toBeEnabled());
  await user.selectOptions(within(dialog).getByLabelText('Motivo'), 'Otro motivo');
  await user.type(within(dialog).getByLabelText('Detalle'), ' Alquiler del local ');
  await user.click(cancelButton(dialog));
};

describe('Calendario (/admin/rentals)', () => {
  beforeEach(() => { vi.spyOn(window, 'confirm').mockReturnValue(true); });
  afterEach(() => { window.confirm.mockRestore(); });

  it('points to the renters page when nobody is registered yet', async () => {
    const user = userEvent.setup();
    setup({ renters: [], rentals: [] });
    await screen.findByRole('region', { name: 'Calendario' });
    await user.click(screen.getByRole('button', { name: 'Nuevo alquiler' }));

    const dialog = screen.getByRole('dialog', { name: 'Nuevo alquiler' });
    expect(within(dialog).getByRole('link', { name: 'Registra un arrendatario' })).toHaveAttribute('href', '/admin/renters');
  });

  it('offers no room select while the academy has one room', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = await openNewRental(user);
    expect(within(dialog).queryByLabelText('Salón')).not.toBeInTheDocument();
  });

  it('defaults the rent to hours times the rate, following the times until the admin edits it', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '10:00', to: '12:00' });
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('80.00');
    set(dialog, 'Hasta', '13:00');
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('120.00');

    set(dialog, 'Alquiler', '100');
    set(dialog, 'Hasta', '14:00');
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('100');
  });

  it('leaves the rent empty and says so when no rate covers the block', async () => {
    const user = userEvent.setup();
    setup({ rates: [] });
    const dialog = await openNewRental(user);

    fill(dialog, { from: '10:00', to: '12:00' });
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('');
    expect(within(dialog).getByText('No hay una tarifa que cubra este horario: escribe el alquiler.')).toBeInTheDocument();
  });

  it('creates the rental with the chosen renter, room and times, then reads the list again', async () => {
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
    fill(dialog, { from: '08:00', to: '10:00' });
    set(dialog, 'Nota (opcional)', 'Ensayo');
    await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

    expect(services.rentalsAdmin.createRental).toHaveBeenCalledWith({
      roomId: 'sala-1', renterId: 'r2', date: FUTURE, startsAt: '08:00', endsAt: '10:00', rent: 80, note: 'Ensayo', publicTitle: null,
    });
    await waitFor(() => expect(services.rentalsAdmin.listRentals).toHaveBeenCalledTimes(2));
  });

  it('asks for the renter before writing', async () => {
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '08:00', to: '10:00' });
    await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

    expect(within(dialog).getByRole('alert')).toHaveTextContent('Elige quién alquila.');
    expect(services.rentalsAdmin.createRental).not.toHaveBeenCalled();
  });

  it('blocks a time outside the opening hours and disables saving', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = await openNewRental(user);

    await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');
    fill(dialog, { from: '07:00', to: '09:00' });

    expect(within(dialog).getByText(/entre las 08:00 y las 22:30/)).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeDisabled();
  });

  it('names the class holding the slot, and cancels it so the rental fits', async () => {
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
    fill(dialog, { from: '20:00', to: '22:00' });

    expect(within(dialog).getByText('Choca con la clase de Salsa, de 19:00 a 21:00.')).toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeDisabled();

    await cancelWithReason(user, dialog);

    expect(window.confirm).toHaveBeenCalledWith('¿Anular la clase de Salsa del 3 de febrero de 2099, de 19:00 a 21:00?');
    expect(services.coursesAdmin.cancelClassDate).toHaveBeenCalledWith({
      courseId: 'c1', date: FUTURE, startsAt: '19:00', reasonId: 'other', detail: 'Alquiler del local',
    });
    await waitFor(() => expect(within(dialog).queryByText(/Choca con/)).not.toBeInTheDocument());
    expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeEnabled();
  });

  it('keeps the class when the admin does not confirm the cancellation', async () => {
    window.confirm.mockReturnValue(false);
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '20:00', to: '22:00' });
    await cancelWithReason(user, dialog);

    expect(services.coursesAdmin.cancelClassDate).not.toHaveBeenCalled();
    expect(within(dialog).getByText(/Choca con la clase de Salsa/)).toBeInTheDocument();
  });

  it('does not cancel the class without a reason, nor the detail of another reason', async () => {
    const user = userEvent.setup();
    const services = setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '20:00', to: '22:00' });
    expect(within(dialog).queryByLabelText('Motivo')).not.toBeInTheDocument();
    await user.click(cancelButton(dialog));
    await waitFor(() => expect(cancelButton(dialog)).toBeEnabled());
    await user.click(cancelButton(dialog));
    expect(within(dialog).getByText('Elige un motivo.')).toBeInTheDocument();

    await user.selectOptions(within(dialog).getByLabelText('Motivo'), 'Otro motivo');
    await user.click(cancelButton(dialog));
    expect(within(dialog).getByText('Escribe el motivo en el detalle.')).toBeInTheDocument();
    expect(window.confirm).not.toHaveBeenCalled();
    expect(services.coursesAdmin.cancelClassDate).not.toHaveBeenCalled();
  });

  it('shows a fixed message when the class cannot be cancelled', async () => {
    const user = userEvent.setup();
    setup({ courses: { cancelClassDate: vi.fn(async () => ({ ok: false, code: 'DUPLICATE', message: 'raw' })) } });
    const dialog = await openNewRental(user);

    fill(dialog, { from: '20:00', to: '22:00' });
    await cancelWithReason(user, dialog);

    expect(await within(dialog).findByText('Esa clase ya estaba anulada. Recarga la página.')).toBeInTheDocument();
  });

  it('names the renter and time of another rental that clashes, with no cancel button', async () => {
    const user = userEvent.setup();
    setup();
    const dialog = await openNewRental(user);

    fill(dialog, { from: '11:00', to: '13:00' });

    expect(within(dialog).getByText('Choca con el alquiler de Ana Ruiz, de 10:00 a 12:00.')).toBeInTheDocument();
    expect(within(dialog).queryByRole('button', { name: 'Anular esa clase' })).not.toBeInTheDocument();
    expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeDisabled();
  });

  it('gives the database refusal of a clash its own message, keeping the form', async () => {
    const user = userEvent.setup();
    setup({ admin: { createRental: vi.fn(async () => ({ ok: false, code: 'OVERLAP', message: 'raw' })) } });
    const dialog = await openNewRental(user);

    await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');
    fill(dialog, { from: '10:30', to: '11:00' });
    set(dialog, 'Fecha', '2099-02-04');
    await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

    expect(await within(dialog).findByText('Ese horario ya está ocupado por una clase o por otro alquiler.')).toBeInTheDocument();
    expect(within(dialog).getByLabelText('Desde')).toHaveValue('10:30');
  });

  describe('public text (S9)', () => {
    it('takes an optional public text, with a hint, and writes it trimmed', async () => {
      const user = userEvent.setup();
      const services = setup();
      const dialog = await openNewRental(user);

      expect(within(dialog).getByText('Si lo dejas vacío, el horario público muestra "Espacio alquilado".')).toBeInTheDocument();
      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      fill(dialog, { from: '08:00', to: '10:00' });
      set(dialog, 'Texto para el horario público', '  Clase de tango ');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

      expect(services.rentalsAdmin.createRental).toHaveBeenCalledWith(
        expect.objectContaining({ publicTitle: 'Clase de tango' }),
      );
    });

    it('refuses a public text over 80 characters before writing', async () => {
      const user = userEvent.setup();
      const services = setup();
      const dialog = await openNewRental(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      fill(dialog, { from: '08:00', to: '10:00' });
      set(dialog, 'Texto para el horario público', 'x'.repeat(81));
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

      expect(within(dialog).getByRole('alert')).toHaveTextContent('El texto del horario público admite hasta 80 caracteres.');
      expect(services.rentalsAdmin.createRental).not.toHaveBeenCalled();
    });
  });

  describe('a rental that repeats (S11)', () => {
    beforeEach(() => {
      // Wednesday 4 February 2099 in Lima.
      vi.useFakeTimers({ toFake: ['Date'] });
      vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
    });
    afterEach(() => { vi.useRealTimers(); });

    const repeatDialog = async (user) => {
      const dialog = await openNewRental(user);
      await user.click(within(dialog).getByRole('switch', { name: 'Se repite cada semana' }));
      return dialog;
    };

    it('turns the form into days, a period and one time range, with its hints', async () => {
      const user = userEvent.setup();
      setup();
      const dialog = await openNewRental(user);
      expect(within(dialog).getByLabelText('Fecha')).toBeInTheDocument();
      expect(within(dialog).queryByRole('group', { name: 'Días en que se repite' })).not.toBeInTheDocument();

      await user.click(within(dialog).getByRole('switch', { name: 'Se repite cada semana' }));

      expect(within(dialog).queryByLabelText('Fecha')).not.toBeInTheDocument();
      expect(within(dialog).getByRole('group', { name: 'Días en que se repite' })).toBeInTheDocument();
      ['Desde', 'Hasta', 'Hora de inicio', 'Hora de fin', 'Renta mensual acordada'].forEach((label) => {
        expect(within(dialog).getByLabelText(label)).toBeInTheDocument();
      });
      expect(within(dialog).getByText('Si lo dejas vacío, el alquiler sigue "Hasta nuevo aviso".')).toBeInTheDocument();
      expect(within(dialog).getByText('Si lo dejas vacío, se cobran las horas por la tarifa, según las fechas de cada mes.')).toBeInTheDocument();
    });

    it('creates the repeating rental with its days, period, hours, agreed rent and text', async () => {
      const user = userEvent.setup();
      const services = setup();
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Jueves' }));
      await user.click(within(dialog).getByRole('checkbox', { name: 'Martes' }));
      set(dialog, 'Desde', '2099-03-01');
      set(dialog, 'Hora de inicio', '10:00');
      set(dialog, 'Hora de fin', '12:00');
      set(dialog, 'Renta mensual acordada', '300');
      set(dialog, 'Texto para el horario público', 'Clase de tango');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

      expect(services.rentalsAdmin.createRecurringRental).toHaveBeenCalledWith({
        roomId: 'sala-1',
        renterId: 'r2',
        weekdays: [2, 4],
        startsAt: '10:00',
        endsAt: '12:00',
        startsOn: '2099-03-01',
        endsOn: null,
        monthlyRent: 300,
        publicTitle: 'Clase de tango',
        note: null,
      });
      expect(services.rentalsAdmin.createRental).not.toHaveBeenCalled();
      await waitFor(
        () => expect(services.rentalsAdmin.listRecurringRentals).toHaveBeenCalledTimes(2),
      );
    });

    it('needs a day, and an end that is not before the start', async () => {
      const user = userEvent.setup();
      const services = setup();
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      set(dialog, 'Desde', '2099-03-01');
      set(dialog, 'Hora de inicio', '10:00');
      set(dialog, 'Hora de fin', '12:00');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent('Elige al menos un día de la semana.');

      await user.click(within(dialog).getByRole('checkbox', { name: 'Jueves' }));
      set(dialog, 'Hasta', '2099-02-01');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));
      expect(within(dialog).getByRole('alert')).toHaveTextContent('La fecha final no puede ser anterior a la inicial.');
      expect(services.rentalsAdmin.createRecurringRental).not.toHaveBeenCalled();
    });

    it('shows the first clash of the next eight weeks with its date, even on a cancelled class date, and offers no "Anular esa clase"', async () => {
      const user = userEvent.setup();
      // The class of Tuesday 10 February is cancelled; a repeating rental never takes its place.
      const services = setup({
        classCancellations: [{
          id: 'x9', courseId: 'c1', date: '2099-02-10', startsAt: '19:00', reason: null,
        }],
      });
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r2');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Martes' }));
      set(dialog, 'Desde', '2099-02-01');
      set(dialog, 'Hora de inicio', '19:00');
      set(dialog, 'Hora de fin', '20:00');

      expect(within(dialog).getByText('10 de febrero de 2099: Choca con la clase de Salsa, de 19:00 a 21:00.')).toBeInTheDocument();
      expect(within(dialog).queryByRole('button', { name: 'Anular esa clase' })).not.toBeInTheDocument();
      expect(within(dialog).getByRole('button', { name: 'Crear alquiler' })).toBeDisabled();
      expect(services.rentalsAdmin.createRecurringRental).not.toHaveBeenCalled();
    });

    it('shows a clash with another repeating rental, and with an end date no clash beyond it', async () => {
      const user = userEvent.setup();
      setup({ recurring: [repeating('rr1', { weekdays: [4], startsAt: '18:00', endsAt: '20:00' })] });
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Jueves' }));
      set(dialog, 'Desde', '2099-02-01');
      set(dialog, 'Hora de inicio', '19:00');
      set(dialog, 'Hora de fin', '21:00');
      expect(within(dialog).getByText('5 de febrero de 2099: Choca con el alquiler de Beto Luna, de 18:00 a 20:00.')).toBeInTheDocument();

      // Ending on 4 February leaves no Thursday to check.
      set(dialog, 'Hasta', '2099-02-04');
      expect(within(dialog).queryByText(/Choca con/)).not.toBeInTheDocument();
    });

    it('gives the database refusal its own message, keeping the form', async () => {
      const user = userEvent.setup();
      setup({ admin: { createRecurringRental: vi.fn(async () => ({ ok: false, code: 'OVERLAP' })) } });
      const dialog = await repeatDialog(user);

      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');
      await user.click(within(dialog).getByRole('checkbox', { name: 'Lunes' }));
      set(dialog, 'Desde', '2099-03-01');
      set(dialog, 'Hora de inicio', '09:00');
      set(dialog, 'Hora de fin', '10:00');
      await user.click(within(dialog).getByRole('button', { name: 'Crear alquiler' }));

      expect(await within(dialog).findByText('Ese horario ya está ocupado por una clase o por otro alquiler.')).toBeInTheDocument();
      expect(within(dialog).getByLabelText('Hora de inicio')).toHaveValue('09:00');
    });

    it('lets a one-off rental take a cancelled date of a repeating rental, but not a standing one', async () => {
      const user = userEvent.setup();
      setup({
        recurring: [repeating('rr1', { weekdays: [4], startsAt: '18:00', endsAt: '20:00' })],
        recurringCancellations: [{
          id: 'rc1', recurringRentalId: 'rr1', date: '2099-02-12', reason: null,
        }],
      });
      const dialog = await openNewRental(user);
      await user.selectOptions(within(dialog).getByLabelText('Arrendatario'), 'r1');

      fill(dialog, { date: '2099-02-12', from: '18:00', to: '19:00' });
      expect(within(dialog).queryByText(/Choca con/)).not.toBeInTheDocument();
      set(dialog, 'Fecha', '2099-02-19');
      expect(within(dialog).getByText('Choca con el alquiler de Beto Luna, de 18:00 a 20:00.')).toBeInTheDocument();
    });
  });
});

describe('Calendario, the room agenda', () => {
  beforeEach(() => {
    // Wednesday 4 February 2099 in Lima: the agenda opens on the week of FUTURE (a Tuesday).
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
  });
  afterEach(() => { vi.useRealTimers(); });

  const agenda = async () => within(await screen.findByRole('region', { name: 'Agenda de la sala' }));
  const dayOf = async (name) => {
    const inAgenda = await agenda();
    await userEvent.click(inAgenda.getByRole('button', { name }));
    return within(inAgenda.getByRole('heading', { level: 4 }).parentElement);
  };
  const tuesday = () => dayOf(/^Mar 3/);

  // It was above the rentals list on the one long page; S4 gives it a page of its own.
  it('shows the room agenda on its page, with the rental, the class and the free gaps', async () => {
    setup();

    const inAgenda = await tuesday();
    const items = inAgenda.getAllByRole('listitem').map((li) => li.textContent);
    expect(items[0]).toMatch(/08:00–10:00.*Libre/);
    expect(items[1]).toMatch(/10:00–12:00.*Ana Ruiz/);
    expect(items.some((text) => /19:00–21:00.*Salsa/.test(text))).toBe(true);
    expect(screen.getByRole('region', { name: 'Calendario' }))
      .toContainElement(screen.getByRole('region', { name: 'Agenda de la sala' }));
  });

  it('opens "Nuevo alquiler" with the date and hours of the free gap', async () => {
    const user = userEvent.setup();
    setup();

    // Thursday 5 February, a day with no class: the whole opening hours are free.
    await user.click((await dayOf(/^Jue 5/)).getAllByRole('button', { name: /^Alquilar/ })[0]);
    const dialog = screen.getByRole('dialog', { name: 'Nuevo alquiler' });
    expect(within(dialog).getByLabelText('Fecha')).toHaveValue('2099-02-05');
    expect(within(dialog).getByLabelText('Desde')).toHaveValue('08:00');
    expect(within(dialog).getByLabelText('Hasta')).toHaveValue('22:30');
    // The suggested rent follows the hours: 14 h 30 min at 40.
    expect(within(dialog).getByLabelText('Alquiler')).toHaveValue('580.00');
  });

  it('keeps the new rental form empty when it is opened without a gap', async () => {
    const user = userEvent.setup();
    setup();

    await user.click((await dayOf(/^Jue 5/)).getAllByRole('button', { name: /^Alquilar/ })[0]);
    await user.click(screen.getByRole('button', { name: 'Cancelar' }));
    await user.click(screen.getByRole('button', { name: 'Nuevo alquiler' }));
    const dialog = screen.getByRole('dialog', { name: 'Nuevo alquiler' });
    expect(within(dialog).getByLabelText('Fecha')).toHaveValue('');
    expect(within(dialog).getByLabelText('Desde')).toHaveValue('');
    expect(within(dialog).getByLabelText('Hasta')).toHaveValue('');
  });

  it('shows the occurrences of repeating rentals as rentals, leaving cancelled dates and cancelled rentals out', async () => {
    const user = userEvent.setup();
    setup({
      recurring: [repeating('rr1')],
      recurringCancellations: [{
        id: 'rc1', recurringRentalId: 'rr1', date: '2099-02-12', reason: null,
      }],
      rentals: [rental('rent-future', FUTURE, '10:00', '12:00', 80, RENTERS[0], { cancelledAt: '2099-02-01T10:00:00Z', cancelReason: null })],
    });
    const inAgenda = await agenda();

    await user.click(inAgenda.getByRole('button', { name: /^Jue 5/ }));
    expect(inAgenda.getAllByRole('listitem').map((li) => li.textContent).some((text) => /18:00–20:00.*Alquiler · Beto Luna/.test(text))).toBe(true);

    // The cancelled rental of Tuesday 3 frees its hours.
    await user.click(inAgenda.getByRole('button', { name: /^Mar 3/ }));
    expect(inAgenda.queryByText(/Alquiler · Ana Ruiz/)).not.toBeInTheDocument();

    // Next week, the cancelled Thursday has no rental.
    await user.click(inAgenda.getByRole('button', { name: 'Semana siguiente' }));
    await user.click(inAgenda.getByRole('button', { name: /^Jue 12/ }));
    expect(inAgenda.queryByText(/Alquiler · Beto Luna/)).not.toBeInTheDocument();
  });

  it('offers "Alquilar" on no gap of a day before today, and on today', async () => {
    const user = userEvent.setup();
    setup();
    const inAgenda = await agenda();

    await user.click(inAgenda.getByRole('button', { name: /^Lun 2/ }));
    expect(inAgenda.getByText('Libre')).toBeInTheDocument();
    expect(inAgenda.queryByRole('button', { name: /^Alquilar/ })).not.toBeInTheDocument();

    await user.click(inAgenda.getByRole('button', { name: /^Mié 4/ }));
    expect(inAgenda.getAllByRole('button', { name: /^Alquilar/ }).length).toBeGreaterThan(0);
  });
});
