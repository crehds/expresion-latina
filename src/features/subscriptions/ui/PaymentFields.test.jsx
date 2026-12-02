/* eslint-disable react/prop-types */
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import PaymentFields from './PaymentFields';

function Harness({ initial = { amount: '', method: '', paidOn: '' }, errors = undefined, spy }) {
  const [value, setValue] = useState(initial);
  return (
    <PaymentFields
      value={value}
      errors={errors}
      onChange={(next) => { spy(next); setValue(next); }}
    />
  );
}

describe('PaymentFields', () => {
  it('reports each typed value with the other two kept', async () => {
    const spy = vi.fn();
    const user = userEvent.setup();
    render(<Harness spy={spy} />);
    await user.type(screen.getByLabelText('Monto'), '80');
    await user.selectOptions(screen.getByLabelText('Medio'), 'qr');
    await user.type(screen.getByLabelText('Fecha del pago'), '2026-12-01');
    expect(spy).toHaveBeenLastCalledWith({ amount: '80', method: 'qr', paidOn: '2026-12-01' });
    expect(screen.getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Elige…', 'Efectivo', 'QR', 'Transferencia', 'Tarjeta']);
  });

  it('shows every error it is given at once', () => {
    render(<Harness
      spy={vi.fn()}
      errors={{ amount: 'Monto mal', method: 'Medio mal', paidOn: 'Fecha mal' }}
    />);
    expect(screen.getAllByRole('alert').map((a) => a.textContent))
      .toEqual(['Monto mal', 'Medio mal', 'Fecha mal']);
    expect(screen.getByLabelText('Monto')).toHaveAttribute('aria-invalid', 'true');
  });

  it('stops the date picker at today in Lima', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-02T03:00:00Z')); // 22:00 on 1 December in Lima
    render(<Harness spy={vi.fn()} />);
    expect(screen.getByLabelText('Fecha del pago')).toHaveAttribute('max', '2026-12-01');
    vi.useRealTimers();
  });
});
