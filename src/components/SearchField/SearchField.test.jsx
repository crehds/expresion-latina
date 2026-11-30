import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SearchField from './SearchField';

// eslint-disable-next-line react/prop-types
function Harness({ hideLabel = false, onChange = () => {} }) {
  const [value, setValue] = useState('');
  return (
    <SearchField
      label="Buscar alumno"
      value={value}
      hideLabel={hideLabel}
      onChange={(text) => { onChange(text); setValue(text); }}
    />
  );
}

describe('SearchField', () => {
  it('is a search box named by its label', () => {
    render(<Harness />);
    const box = screen.getByRole('searchbox', { name: 'Buscar alumno' });
    expect(box).toHaveAttribute('type', 'search');
    expect(screen.getByText('Buscar alumno')).not.toHaveClass('sr-only');
  });

  it('reports the typed text', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.type(screen.getByRole('searchbox'), 'ana');
    expect(onChange).toHaveBeenLastCalledWith('ana');
    expect(screen.getByRole('searchbox')).toHaveValue('ana');
  });

  it('can hide its label from sight and keep it for screen readers', () => {
    render(<Harness hideLabel />);
    expect(screen.getByRole('searchbox', { name: 'Buscar alumno' })).toBeInTheDocument();
    expect(screen.getByText('Buscar alumno')).toHaveClass('sr-only');
  });
});
