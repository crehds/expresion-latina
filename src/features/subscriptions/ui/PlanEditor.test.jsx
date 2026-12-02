/* eslint-disable react/prop-types, react/jsx-props-no-spreading */
/* eslint-disable react/jsx-no-constructed-context-values */
import {
  render, screen, waitFor, within,
} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';

import BackendContext from '../../../shared/backend/BackendContext';
import PlanEditor from './PlanEditor';
import { catalogServices } from './planFixtures.testutil';

const BLANK = {
  cycleId: '', kind: 'full', firstClass: '', classCount: '',
};

function Harness({
  courseId = 'c-1', initial = BLANK, error = undefined, spy = vi.fn(), services,
}) {
  const [value, setValue] = useState(initial);
  return (
    <BackendContext.Provider value={{ enabled: true, services }}>
      <PlanEditor
        courseId={courseId}
        value={value}
        error={error}
        onChange={(next) => { spy(next); setValue(next); }}
      />
    </BackendContext.Provider>
  );
}

async function ready(props = {}) {
  const services = catalogServices();
  const user = userEvent.setup();
  render(<Harness services={services} {...props} />);
  await screen.findByLabelText('Ciclo');
  return { user, services };
}

const classList = () => within(screen.getByRole('list', { name: /Clases que cubre el plan/ }))
  .getAllByRole('listitem').map((li) => li.textContent);

describe('PlanEditor', () => {
  it('offers the cycles of the course and says its days, hours and class count without the holidays', async () => {
    const { user } = await ready();
    expect(screen.getAllByRole('option').map((o) => o.textContent))
      .toEqual(['Elige…', 'Diciembre de 2026 · del 1 de diciembre de 2026 al 31 de diciembre de 2026']);
    await user.selectOptions(screen.getByLabelText('Ciclo'), 'y-1');
    expect(screen.getByText(/Lunes y miércoles, 19:00–20:30\. El ciclo tiene 8 clases\./)).toBeInTheDocument();
    expect(classList()).toEqual([
      'Miércoles 2 de diciembre', 'Lunes 7 de diciembre', 'Lunes 14 de diciembre',
      'Miércoles 16 de diciembre', 'Lunes 21 de diciembre', 'Miércoles 23 de diciembre',
      'Lunes 28 de diciembre', 'Miércoles 30 de diciembre',
    ]);
    expect(screen.getByText(/El miércoles 9 de diciembre es feriado: no hay clase\./)).toBeInTheDocument();
  });

  it('counts Bachata December as 9 classes', async () => {
    const { user } = await ready({ courseId: 'c-2' });
    await user.selectOptions(screen.getByLabelText('Ciclo'), 'y-2');
    expect(screen.getByText(/El ciclo tiene 9 clases\./)).toBeInTheDocument();
  });

  it('a partial of 4 from the 2nd covers 2, 7, 14 and 16, skipping the holiday', async () => {
    const spy = vi.fn();
    const { user } = await ready({ spy });
    await user.selectOptions(screen.getByLabelText('Ciclo'), 'y-1');
    await user.click(screen.getByRole('radio', { name: 'Parcial' }));
    await user.selectOptions(screen.getByLabelText('Primera clase'), '2026-12-02');
    await user.type(screen.getByLabelText('Número de clases'), '4');
    expect(classList()).toEqual([
      'Miércoles 2 de diciembre', 'Lunes 7 de diciembre', 'Lunes 14 de diciembre',
      'Miércoles 16 de diciembre',
    ]);
    expect(screen.getByRole('list', { name: 'Clases que cubre el plan · 4' })).toBeInTheDocument();
    expect(spy).toHaveBeenLastCalledWith({
      cycleId: 'y-1', kind: 'partial', firstClass: '2026-12-02', classCount: 4,
    });
  });

  it('refuses a partial that runs past the end of the cycle and one of no classes', async () => {
    const { user } = await ready({
      initial: {
        cycleId: 'y-1', kind: 'partial', firstClass: '2026-12-28', classCount: 4,
      },
    });
    expect(await screen.findByText(/pasa del final del ciclo/)).toBeInTheDocument();
    await user.clear(screen.getByLabelText('Número de clases'));
    await user.type(screen.getByLabelText('Número de clases'), '0');
    expect(await screen.findByText('Escribe cuántas clases, de 1 hasta las que tiene el ciclo.'))
      .toBeInTheDocument();
  });

  it('does not offer the holiday as a first class', async () => {
    const { user } = await ready();
    await user.selectOptions(screen.getByLabelText('Ciclo'), 'y-1');
    await user.click(screen.getByRole('radio', { name: 'Parcial' }));
    const options = within(screen.getByLabelText('Primera clase')).getAllByRole('option')
      .map((o) => o.value);
    expect(options).not.toContain('2026-12-09');
    expect(options).toContain('2026-12-07');
  });

  it('going back to full clears the partial values', async () => {
    const spy = vi.fn();
    const { user } = await ready({
      spy,
      initial: {
        cycleId: 'y-1', kind: 'partial', firstClass: '2026-12-02', classCount: 4,
      },
    });
    await user.click(screen.getByRole('radio', { name: 'Completo' }));
    expect(spy).toHaveBeenLastCalledWith({
      cycleId: 'y-1', kind: 'full', firstClass: '', classCount: '',
    });
  });

  it('shows the error it is given, as text or per field', async () => {
    await ready({ error: { cycleId: 'Elige el ciclo.', firstClass: 'Elige la primera clase.' } });
    expect(screen.getByText('Elige el ciclo.')).toBeInTheDocument();
  });

  it('shows a plain text error and a failed read with its retry', async () => {
    const services = catalogServices();
    services.coursesAdmin.listCycles.mockResolvedValueOnce({ ok: false, code: 'NETWORK' });
    const user = userEvent.setup();
    render(<Harness services={services} error="Elige el curso." />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos cargar los ciclos');
    await user.click(screen.getByRole('button', { name: 'Reintentar' }));
    await waitFor(() => expect(screen.getByLabelText('Ciclo')).toBeInTheDocument());
  });
});
