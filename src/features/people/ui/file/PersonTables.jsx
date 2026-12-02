/**
 * The two tables of a person's file: their subscriptions and the payments of those subscriptions.
 * Both stack into cards on a phone (S4, S5). `rows` come from `personFileModel`.
 */
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { Button, DataTable } from '../../../../components';
import { formatDateOnlyOrNull } from '../../../../shared/dateOnly';
import { METHOD_LABEL, STATE_LABEL, formatSoles } from '../../../subscriptions/ui/subscriptionsCopy';

const NO_SUBSCRIPTIONS = 'Todavía no tiene suscripciones.';
const NO_PAYMENTS = 'Todavía no hay pagos registrados.';

export function SubscriptionsTable({ rows, personId, onPay }) {
  const lines = (row, key) => row.plans.map((p) => (
    <div key={p.id}>
      {row.plans.length > 1 && <span className="person-file__course">{p.course}</span>}
      <span>{p[key]}</span>
      {key === 'text' && p.classes && <span className="person-file__classes">{p.classes}</span>}
      {key === 'cycle' && <span className="person-file__classes">{p.dates}</span>}
    </div>
  ));
  const columns = [
    {
      key: 'name',
      header: 'Curso o paquete',
      render: (row) => (
        <>
          <strong>{row.name}</strong>
          <span className="person-file__classes">{row.origin}</span>
        </>
      ),
    },
    { key: 'plan', header: 'Plan', render: (row) => lines(row, 'text') },
    { key: 'cycle', header: 'Ciclo', render: (row) => lines(row, 'cycle') },
    {
      key: 'state',
      header: 'Estado',
      render: (row) => (
        <>
          <span>{STATE_LABEL[row.state]}</span>
          {row.since && <span className="person-file__classes">{row.since}</span>}
        </>
      ),
    },
    {
      key: 'paid',
      header: 'Pago',
      render: (row) => (
        <>
          <span>{row.paid}</span>
          {row.canPay && (
            <Button size="sm" onClick={() => onPay(row)}>Registrar pago</Button>
          )}
          {row.reviewable && (
            <Link className="button button--secondary button--sm" to={`/admin/subscriptions?status=pending&person=${personId}`}>
              Revisar solicitud
            </Link>
          )}
        </>
      ),
    },
  ];
  return (
    <DataTable
      stacked
      caption="Suscripciones de la persona"
      columns={columns}
      rows={rows}
      rowKey={(row) => row.id}
      emptyMessage={NO_SUBSCRIPTIONS}
    />
  );
}

export function PaymentsTable({ rows }) {
  const columns = [
    { key: 'amount', header: 'Monto', render: (p) => formatSoles(p.amount) },
    { key: 'method', header: 'Medio', render: (p) => METHOD_LABEL[p.method] ?? p.method },
    { key: 'paidOn', header: 'Fecha', render: (p) => formatDateOnlyOrNull(p.paidOn) },
    { key: 'what', header: 'Qué pagó' },
  ];
  return (
    <DataTable
      stacked
      caption="Pagos de las suscripciones"
      columns={columns}
      rows={rows}
      rowKey={(p) => p.id}
      emptyMessage={NO_PAYMENTS}
    />
  );
}

const rowsShape = PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired }));
SubscriptionsTable.propTypes = {
  rows: rowsShape.isRequired,
  personId: PropTypes.string.isRequired,
  onPay: PropTypes.func.isRequired,
};
PaymentsTable.propTypes = { rows: rowsShape.isRequired };
