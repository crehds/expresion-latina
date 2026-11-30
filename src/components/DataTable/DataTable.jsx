import PropTypes from 'prop-types';

import './css/data-table.css';

const cellClass = (base, align) => (align === 'end' ? `${base} ${base}--end` : base);

export default function DataTable({
  caption,
  columns,
  rows,
  rowKey,
  emptyMessage,
}) {
  return (
    <div className="data-table">
      <table className="data-table__table">
        <caption className="sr-only">{caption}</caption>
        <thead>
          <tr>
            {columns.map(({ key, header, align }) => (
              <th key={key} scope="col" className={cellClass('data-table__head', align)}>{header}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.length === 0 && (
            <tr>
              <td className="data-table__empty" colSpan={columns.length}>{emptyMessage}</td>
            </tr>
          )}
          {rows.map((row) => (
            <tr key={rowKey(row)}>
              {columns.map(({ key, render, align }) => (
                <td key={key} className={cellClass('data-table__cell', align)}>
                  {render ? render(row) : row[key]}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

DataTable.propTypes = {
  /** Names the table for assistive technology; it is not drawn. */
  caption: PropTypes.string.isRequired,
  columns: PropTypes.arrayOf(PropTypes.shape({
    key: PropTypes.string.isRequired,
    header: PropTypes.node.isRequired,
    render: PropTypes.func,
    align: PropTypes.oneOf(['start', 'end']),
  })).isRequired,
  rows: PropTypes.arrayOf(PropTypes.shape({})).isRequired,
  rowKey: PropTypes.func.isRequired,
  emptyMessage: PropTypes.string.isRequired,
};
