import { render, screen, within } from '@testing-library/react';

import DataTable from './DataTable';

const columns = [
  { key: 'name', header: 'Nombre' },
  {
    key: 'level', header: 'Nivel', align: 'end', render: (row) => `Nivel ${row.level}`,
  },
];
const rows = [{ id: 1, name: 'Salsa', level: 'A' }, { id: 2, name: 'Bachata', level: 'B' }];

describe('DataTable', () => {
  it('is a table named by its caption', () => {
    render(<DataTable caption="Cursos" columns={columns} rows={rows} rowKey={(r) => r.id} emptyMessage="Sin cursos" />);
    expect(screen.getByRole('table', { name: 'Cursos' })).toBeInTheDocument();
  });

  it('renders headers, cells and custom renders', () => {
    render(<DataTable caption="Cursos" columns={columns} rows={rows} rowKey={(r) => r.id} emptyMessage="Sin cursos" />);
    expect(screen.getByRole('columnheader', { name: 'Nombre' })).toBeInTheDocument();
    expect(screen.getAllByRole('row')).toHaveLength(3);
    const row = screen.getByRole('row', { name: /Salsa/ });
    expect(within(row).getByRole('cell', { name: 'Nivel A' })).toHaveClass('data-table__cell--end');
  });

  it('shows the empty message in a single row', () => {
    render(<DataTable caption="Cursos" columns={columns} rows={[]} rowKey={(r) => r.id} emptyMessage="Sin cursos" />);
    expect(screen.getAllByRole('row')).toHaveLength(2);
    expect(screen.getByRole('cell', { name: 'Sin cursos' })).toHaveAttribute('colspan', '2');
  });
});
