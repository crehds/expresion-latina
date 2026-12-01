import { readFileSync } from 'node:fs';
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

  describe('stacked (opt-in)', () => {
    it('changes nothing unless asked', () => {
      const { container } = render(<DataTable caption="Cursos" columns={columns} rows={rows} rowKey={(r) => r.id} emptyMessage="Sin cursos" />);
      expect(container.querySelector('.data-table--stacked')).toBeNull();
      expect(container.querySelector('[data-label]')).toBeNull();
    });

    it('marks the table and gives each cell the header it answers', () => {
      const { container } = render(<DataTable stacked caption="Cursos" columns={columns} rows={rows} rowKey={(r) => r.id} emptyMessage="Sin cursos" />);
      expect(container.querySelector('.data-table')).toHaveClass('data-table--stacked');
      const row = screen.getByRole('row', { name: /Salsa/ });
      expect(within(row).getByRole('cell', { name: 'Nivel A' })).toHaveAttribute('data-label', 'Nivel');
    });

    it('stacks only below 900px, with controls of 4.4rem, and leaves the other tables alone', () => {
      const css = readFileSync('src/components/DataTable/css/data-table.css', 'utf8');
      const media = css.match(/@media \(max-width: 899\.98px\)\s*\{([\s\S]*)\}\s*$/)[1];
      expect(media).toMatch(/\.data-table--stacked \.data-table__cell\s*\{[^}]*display:\s*flex;/);
      expect(media).toMatch(/\.data-table--stacked \.data-table__cell::before\s*\{[^}]*content:\s*attr\(data-label\);/);
      expect(media).toMatch(/\.data-table--stacked \.button\s*\{[^}]*min-height:\s*4\.4rem;/);
      expect(css.slice(0, css.indexOf('@media'))).not.toMatch(/stacked/);
    });
  });
});
