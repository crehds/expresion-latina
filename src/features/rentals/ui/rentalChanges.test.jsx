import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import {
  payment, renderRentals, rental, repeating, set, RENTERS,
} from '../../../pages/Admin/AdminRentals.testUtils';

// Postponing a rental and the agreements with its renter, from the detail panel.
const PATH = '/admin/rentals/detail/rental/r-1';
const open = async (user, overrides, path = PATH) => {
  const services = renderRentals(path, overrides);
  await user.click(await screen.findByRole('button', { name: 'Abrir detalle' }));
  return services;
};
const dialogOf = (name) => screen.getByRole('dialog', { name });
// Wednesday 11 February 2099; 18 February is the Wednesday after.
const one = (extra) => rental('r-1', '2099-02-11', '12:00', '14:00', 80, RENTERS[0], extra);
const paid = payment('p1', 80, { rentalId: 'r-1' });
const agreement = (extra) => ({
  id: 'g1', rentalId: 'r-1', recurringRentalId: null, month: null, text: 'Usa media hora menos.', amount: 20, method: 'transfer', refundedOn: '2099-02-05', createdAt: '2099-02-05T15:00:00Z', ...extra,
});
const moved = {
  id: 'm1', rentalId: 'r-1', date: '2099-02-09', startsAt: '12:00', endsAt: '14:00', reason: 'Viaja esa semana.',
};

describe('changes of a rental', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2099-02-04T15:00:00Z'));
    vi.spyOn(window, 'confirm').mockReturnValue(true);
  });
  afterEach(() => {
    vi.useRealTimers();
    window.confirm.mockRestore();
  });

  it('postpones a rental with its reason and comes back to its detail', async () => {
    const user = userEvent.setup();
    const services = await open(user, { rentals: [one()] });

    await user.click(within(dialogOf('Ana Ruiz')).getByRole('button', { name: 'Postergar' }));
    const form = dialogOf('Postergar alquiler');
    expect(form).toHaveTextContent('Ana Ruiz · miércoles 11 de febrero, 12:00 a 14:00');
    expect(form).toHaveTextContent('Sigue en Sala 1.');
    expect(form).toHaveTextContent('El alquiler de S/ 80.00 y lo que ya pagó pasan a la nueva fecha. El salón queda libre el miércoles 11 de 12:00 a 14:00.');
    set(form, 'Nueva fecha', '2099-02-18');
    set(form, 'Hasta', '13:30');
    await user.type(within(form).getByLabelText('Motivo (opcional)'), 'Viaja.');
    await user.click(within(form).getByRole('button', { name: 'Postergar alquiler' }));

    await waitFor(() => expect(services.rentalsAdmin.postponeRental).toHaveBeenCalledWith('r-1', {
      date: '2099-02-18', startsAt: '12:00', endsAt: '13:30', reason: 'Viaja.',
    }));
    expect(await screen.findByRole('dialog', { name: 'Ana Ruiz' })).toBeInTheDocument();
  });

  it('does not send the same slot, a past date or a taken room', async () => {
    const user = userEvent.setup();
    const services = await open(user, {
      rentals: [one(), rental('r-2', '2099-02-18', '12:00', '14:00', 80, RENTERS[1])],
    });
    await user.click(within(dialogOf('Ana Ruiz')).getByRole('button', { name: 'Postergar' }));
    const form = dialogOf('Postergar alquiler');
    const submit = () => user.click(within(form).getByRole('button', { name: 'Postergar alquiler' }));

    await submit();
    expect(within(form).getByRole('alert')).toHaveTextContent('Elige una fecha válida.');
    set(form, 'Nueva fecha', '2099-02-11');
    await submit();
    expect(within(form).getByRole('alert')).toHaveTextContent('Elige una fecha u horario distintos.');
    set(form, 'Nueva fecha', '2099-02-02');
    await submit();
    expect(within(form).getByRole('alert')).toHaveTextContent('La nueva fecha ya pasó.');
    set(form, 'Nueva fecha', '2099-02-18');
    expect(form).toHaveTextContent('Choca con el alquiler de Beto Luna, de 12:00 a 14:00.');
    expect(within(form).getByRole('button', { name: 'Postergar alquiler' })).toBeDisabled();
    expect(services.rentalsAdmin.postponeRental).not.toHaveBeenCalled();
  });

  it('names the single class that takes the room, and says when the server finds it taken', async () => {
    const user = userEvent.setup();
    const services = await open(user, {
      rentals: [one()],
      singleClassOffers: [{
        id: 'k1', name: 'Taller de giros', genre_id: 'salsa', teacher_id: null, day: '2099-02-18', starts_at: '13:00:00', ends_at: '15:00:00',
      }],
      admin: { postponeRental: vi.fn(async () => ({ ok: false, code: 'OVERLAP' })) },
    });
    await user.click(within(dialogOf('Ana Ruiz')).getByRole('button', { name: 'Postergar' }));
    const form = dialogOf('Postergar alquiler');
    set(form, 'Nueva fecha', '2099-02-18');
    expect(form).toHaveTextContent('Taller de giros');
    expect(within(form).getByRole('button', { name: 'Postergar alquiler' })).toBeDisabled();

    set(form, 'Nueva fecha', '2099-02-25');
    await user.click(within(form).getByRole('button', { name: 'Postergar alquiler' }));
    expect(await within(form).findByRole('alert')).toHaveTextContent('Ese horario ya está ocupado por una clase o por otro alquiler.');
    expect(services.rentalsAdmin.postponeRental).toHaveBeenCalledTimes(1);
  });

  it('shows where a postponed rental was, what was returned and its agreements', async () => {
    const user = userEvent.setup();
    const services = await open(user, {
      rentals: [one()], payments: [paid], postponements: [moved], agreements: [agreement()],
    });
    const dialog = dialogOf('Ana Ruiz');

    expect(within(dialog).getByText('Postergado')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Antes: lunes 9 de febrero, 12:00 a 14:00. Motivo: Viaja esa semana.');
    expect(dialog).toHaveTextContent('S/ 80.00 · Pagado · devuelto S/ 20.00');
    const section = within(dialog).getByRole('region', { name: 'Acuerdos con el arrendatario' });
    expect(section).toHaveTextContent('5 feb 2099');
    expect(section).toHaveTextContent('Usa media hora menos.');
    expect(section).toHaveTextContent('Devolución de S/ 20.00 por transferencia, el 5 de febrero.');
    await user.click(within(section).getByRole('button', { name: 'Quitar el acuerdo del 5 feb 2099' }));
    await waitFor(() => expect(services.rentalsAdmin.removeRentAgreement).toHaveBeenCalledWith('g1'));
  });

  it('shows a cancelled rental with its reason, what it paid and no agreements yet', async () => {
    const user = userEvent.setup();
    await open(user, {
      rentals: [one({ cancelledAt: '2099-02-01', cancelReason: 'No consiguió a su grupo.' })], payments: [paid],
    });
    const dialog = dialogOf('Ana Ruiz');

    expect(within(dialog).getByText('Cancelado')).toBeInTheDocument();
    expect(dialog).toHaveTextContent('Motivo: No consiguió a su grupo.');
    expect(dialog).toHaveTextContent('S/ 80.00 · pagó S/ 80.00');
    expect(dialog).toHaveTextContent('Todavía no hay acuerdos registrados. Anota lo que conversaron, haya o no devolución.');
    expect(within(dialog).queryByRole('button', { name: 'Postergar' })).not.toBeInTheDocument();
  });

  it('records an agreement with and without a refund', async () => {
    const user = userEvent.setup();
    const services = await open(user, {
      rentals: [one({ cancelledAt: '2099-02-01' })], payments: [paid],
    });
    const register = () => user.click(within(dialogOf('Ana Ruiz')).getByRole('button', { name: 'Registrar acuerdo' }));

    await register();
    let form = dialogOf('Registrar acuerdo');
    expect(form).toHaveTextContent('Ana Ruiz · miércoles 11 de febrero, 12:00 a 14:00');
    await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('Escribe qué acordaron.');
    await user.type(within(form).getByLabelText('Qué acordaron'), 'Sin devolución.');
    await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    await waitFor(() => expect(services.rentalsAdmin.addRentAgreement).toHaveBeenLastCalledWith({
      rentalId: 'r-1', text: 'Sin devolución.',
    }));

    await screen.findByRole('dialog', { name: 'Ana Ruiz' });
    await register();
    form = dialogOf('Registrar acuerdo');
    await user.type(within(form).getByLabelText('Qué acordaron'), 'Se devuelve.');
    await user.click(within(form).getByRole('checkbox', { name: 'Hubo una devolución' }));
    expect(form).toHaveTextContent('Pagó S/ 80.00 por este alquiler.');
    await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('El monto debe ser mayor que cero.');
    const amount = within(form).getByLabelText('Monto devuelto');
    await user.type(amount, '200');
    await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('Puedes devolver hasta S/ 80.00.');
    await user.clear(amount);
    await user.type(amount, '20');
    await user.selectOptions(within(form).getByLabelText('Medio'), 'qr');
    await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    await waitFor(() => expect(services.rentalsAdmin.addRentAgreement).toHaveBeenLastCalledWith({
      rentalId: 'r-1', text: 'Se devuelve.', amount: 20, method: 'qr', refundedOn: '2099-02-04',
    }));
  });

  it('records the agreement of a month of a repeating rental and shows its refunds', async () => {
    const user = userEvent.setup();
    const services = await open(user, {
      recurring: [repeating('rr1', { startsOn: '2099-02-01' })],
      payments: [payment('p2', 100, { rentalId: null, recurringRentalId: 'rr1', month: '2099-02-01' })],
      agreements: [agreement({
        rentalId: null, recurringRentalId: 'rr1', month: '2099-02-01', amount: 80,
      })],
    }, '/admin/rentals/detail/recurring/rr1');
    const dialog = dialogOf('Beto Luna');
    expect(within(dialog).getByRole('region', { name: 'Pagos por mes' })).toHaveTextContent('pagado S/ 100.00 · devuelto S/ 80.00');
    expect(within(dialog).getByRole('region', { name: 'Acuerdos con el arrendatario' })).toHaveTextContent('Febrero de 2099 · 5 feb 2099');

    await user.click(within(dialog).getByRole('button', { name: 'Registrar acuerdo' }));
    const form = dialogOf('Registrar acuerdo');
    expect(form).toHaveTextContent('Beto Luna · jueves, 18:00 a 20:00');
    expect(within(form).getByLabelText('Mes')).toHaveDisplayValue('Febrero de 2099');
    await user.type(within(form).getByLabelText('Qué acordaron'), 'No usó una fecha.');
    await user.click(within(form).getByRole('checkbox', { name: 'Hubo una devolución' }));
    expect(form).toHaveTextContent('En febrero pagó S/ 100.00.');
    // 80 of the 100 were already returned.
    await user.type(within(form).getByLabelText('Monto devuelto'), '20.01');
    await user.click(within(form).getByRole('button', { name: 'Guardar acuerdo' }));
    expect(within(form).getByRole('alert')).toHaveTextContent('Puedes devolver hasta S/ 20.00.');
    await user.click(within(form).getByRole('button', { name: 'Cancelar' }));
    expect(services.rentalsAdmin.addRentAgreement).not.toHaveBeenCalled();

    await user.click(within(await screen.findByRole('dialog', { name: 'Beto Luna' })).getByRole('button', { name: /^Pagos Beto Luna .*Febrero de 2099$/ }));
    const payments = dialogOf('Pagos Beto Luna');
    expect(payments).toHaveTextContent('Devolución de S/ 80.00 por transferencia, el 5 de febrero.');
    // What was returned does not reopen the debt: 4 Thursdays x 2 h x 40, less the 100 paid.
    expect(within(payments).getByText('Falta').parentElement).toHaveTextContent('S/ 220.00');
  });
});
