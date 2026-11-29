import { useState } from 'react';
import PropTypes from 'prop-types';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import ChipGroup from './ChipGroup';

const options = [
  { value: 'a', label: 'Salsa' },
  { value: 'b', label: 'Bachata' },
  { value: 'c', label: 'Kizomba' },
];

function Harness({ initial = [], hint = undefined, error = undefined }) {
  const [value, setValue] = useState(initial);
  return (
    <ChipGroup
      legend="Estilos"
      options={options}
      value={value}
      onChange={setValue}
      hint={hint}
      error={error}
    />
  );
}

Harness.propTypes = {
  initial: PropTypes.arrayOf(PropTypes.string),
  hint: PropTypes.string,
  error: PropTypes.string,
};

describe('ChipGroup', () => {
  it('renders the legend and one checkbox per option', () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Estilos' })).toBeInTheDocument();
    expect(screen.getAllByRole('checkbox')).toHaveLength(3);
    expect(screen.getByRole('checkbox', { name: 'Bachata' })).toBeInTheDocument();
  });

  it('reflects the selected values', () => {
    render(<Harness initial={['c']} />);
    expect(screen.getByRole('checkbox', { name: 'Kizomba' })).toBeChecked();
    expect(screen.getByRole('checkbox', { name: 'Salsa' })).not.toBeChecked();
  });

  it('appends in click order and removes on deselect', async () => {
    const onChange = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(
      <ChipGroup legend="Estilos" options={options} value={[]} onChange={onChange} />,
    );
    await user.click(screen.getByRole('checkbox', { name: 'Bachata' }));
    expect(onChange).toHaveBeenLastCalledWith(['b']);
    rerender(<ChipGroup legend="Estilos" options={options} value={['b']} onChange={onChange} />);
    await user.click(screen.getByRole('checkbox', { name: 'Salsa' }));
    expect(onChange).toHaveBeenLastCalledWith(['b', 'a']);
    rerender(<ChipGroup legend="Estilos" options={options} value={['b', 'a']} onChange={onChange} />);
    await user.click(screen.getByRole('checkbox', { name: 'Bachata' }));
    expect(onChange).toHaveBeenLastCalledWith(['a']);
  });

  it('toggles with the keyboard', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab();
    await user.keyboard(' ');
    expect(screen.getByRole('checkbox', { name: 'Salsa' })).toBeChecked();
  });

  it('describes the group with the hint and the error', () => {
    render(<Harness hint="Elige varios" error="Elige al menos uno" />);
    expect(screen.getByRole('group', { name: 'Estilos' }))
      .toHaveAccessibleDescription('Elige varios Elige al menos uno');
    expect(screen.getByRole('alert')).toHaveTextContent('Elige al menos uno');
  });
});
