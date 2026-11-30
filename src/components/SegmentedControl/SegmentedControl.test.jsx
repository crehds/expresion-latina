import { useState } from 'react';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import SegmentedControl from './SegmentedControl';

const options = [
  { value: 'day', label: 'Día' },
  { value: 'genre', label: 'Género' },
  { value: 'teacher', label: 'Profesor' },
];

// eslint-disable-next-line react/prop-types
function Harness({ onChange = () => {} }) {
  const [value, setValue] = useState('day');
  return (
    <SegmentedControl
      legend="Agrupar por"
      options={options}
      value={value}
      onChange={(next) => { onChange(next); setValue(next); }}
    />
  );
}

describe('SegmentedControl', () => {
  it('is a group named by its legend with one radio per option, the value checked', () => {
    render(<Harness />);
    expect(screen.getByRole('group', { name: 'Agrupar por' })).toBeInTheDocument();
    expect(screen.getAllByRole('radio')).toHaveLength(3);
    expect(screen.getByRole('radio', { name: 'Día' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Género' })).not.toBeChecked();
  });

  it('reports the chosen value, one at a time', async () => {
    const onChange = vi.fn();
    render(<Harness onChange={onChange} />);
    await userEvent.click(screen.getByRole('radio', { name: 'Profesor' }));
    expect(onChange).toHaveBeenLastCalledWith('teacher');
    expect(screen.getByRole('radio', { name: 'Profesor' })).toBeChecked();
    expect(screen.getByRole('radio', { name: 'Día' })).not.toBeChecked();
  });

  it('moves the choice with the arrow keys', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    await user.tab();
    expect(screen.getByRole('radio', { name: 'Día' })).toHaveFocus();
    await user.keyboard('{ArrowRight}');
    expect(screen.getByRole('radio', { name: 'Género' })).toBeChecked();
  });
});
