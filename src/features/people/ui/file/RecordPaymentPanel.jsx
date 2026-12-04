/**
 * A payment on a confirmed subscription (S5): amount, method and date, with the amount still owed
 * as the first suggestion. All errors show at once (S13); a refusal of the service says what it
 * means and leaves the panel open. `target` is `{ id, name, remaining }` (soles in cents) or null.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import { Button, SlideOver, SlideOverActions } from '../../../../components';
import { todayInLima } from '../../../../shared/limaCalendar';
import useSubscriptionsAdmin from '../../../subscriptions/composition/useSubscriptionsAdmin';
import PaymentFields from '../../../subscriptions/ui/PaymentFields';
import { paymentErrors, refusalMessage } from '../../../subscriptions/ui/person/personCopy';

const TITLE = 'Registrar pago';

function Form({ target, onClose, onSaved }) {
  const admin = useSubscriptionsAdmin();
  const [payment, setPayment] = useState({
    amount: target.remaining > 0 ? String(target.remaining / 100) : '', method: '', paidOn: todayInLima(new Date()),
  });
  const [errors, setErrors] = useState({});
  const [refusal, setRefusal] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setRefusal('');
    const found = paymentErrors(payment);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    const result = await admin.recordPayment({
      subscriptionId: target.id,
      amount: Number(payment.amount),
      method: payment.method,
      paidOn: payment.paidOn,
    });
    setSaving(false);
    if (result.ok) onSaved();
    else setRefusal(refusalMessage(result.code));
  };

  return (
    <form onSubmit={submit} noValidate>
      <p className="text-md">{target.name}</p>
      <PaymentFields value={payment} errors={errors} onChange={setPayment} />
      {refusal && <p className="text-md" role="alert">{refusal}</p>}
      <SlideOverActions>
        <Button variant="primary" type="submit" disabled={saving}>Guardar pago</Button>
        <Button onClick={onClose}>Cancelar</Button>
      </SlideOverActions>
    </form>
  );
}

const targetShape = PropTypes.shape({
  id: PropTypes.string.isRequired, name: PropTypes.string, remaining: PropTypes.number,
});

Form.propTypes = {
  target: targetShape.isRequired,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};

export default function RecordPaymentPanel({ target = null, onClose, onSaved }) {
  return (
    <SlideOver open={Boolean(target)} title={TITLE} onClose={onClose}>
      {target && <Form key={target.id} target={target} onClose={onClose} onSaved={onSaved} />}
    </SlideOver>
  );
}

RecordPaymentPanel.propTypes = {
  target: targetShape,
  onClose: PropTypes.func.isRequired,
  onSaved: PropTypes.func.isRequired,
};
