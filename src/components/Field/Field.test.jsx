import { render, screen } from '@testing-library/react';

import Field from './Field';

const control = ({ id, describedBy, invalid }) => (
  <input id={id} aria-describedby={describedBy} aria-invalid={invalid || undefined} />
);

describe('Field', () => {
  it('labels the control through its id', () => {
    render(<Field label="Nombre">{control}</Field>);
    expect(screen.getByLabelText('Nombre')).toBeInTheDocument();
  });

  it('describes the control with the hint and the error', () => {
    render(<Field label="Nombre" hint="Como aparece en el horario" error="Es obligatorio">{control}</Field>);
    const input = screen.getByLabelText('Nombre');
    expect(input).toHaveAccessibleDescription('Como aparece en el horario Es obligatorio');
    expect(input).toHaveAttribute('aria-invalid', 'true');
  });

  it('is valid and undescribed without hint or error', () => {
    render(<Field label="Nombre">{control}</Field>);
    const input = screen.getByLabelText('Nombre');
    expect(input).not.toHaveAttribute('aria-describedby');
    expect(input).not.toHaveAttribute('aria-invalid');
  });

  it('announces an error as an alert', () => {
    render(<Field label="Nombre" error="Es obligatorio">{control}</Field>);
    expect(screen.getByRole('alert')).toHaveTextContent('Es obligatorio');
  });

  it('marks a required field in the label', () => {
    render(<Field label="Nombre" required>{control}</Field>);
    expect(screen.getByText('(obligatorio)')).toBeInTheDocument();
  });

  it('gives each field its own id', () => {
    render(
      <>
        <Field label="A">{control}</Field>
        <Field label="B">{control}</Field>
      </>,
    );
    expect(screen.getByLabelText('A').id).not.toBe(screen.getByLabelText('B').id);
  });
});
