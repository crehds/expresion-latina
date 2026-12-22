/**
 * Confirming a pending request (S8, S13): the payment it needs (`PaymentFields`) and, before
 * confirming, an adjustment of each plan (`PlanEditor`; the web only offers the full cycle, a
 * partial is agreed with the academy). Every error shows at once. A plan changed to a partial is
 * sent with the agreed amount, which is the payment's.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';

import {
  Button, SlideOver, SlideOverActions,
} from '../../../../components';
import { RESULT_CODES } from '../../../../shared/backend/resultCodes';
import { todayInLima } from '../../../../shared/limaCalendar';
import { discountFor } from '../../domain/openDiscounts';
import PaymentFields from '../PaymentFields';
import PlanEditor from '../PlanEditor';
import {
  AMOUNT_HINT, CANCEL, CONFIRM_TITLE, FREE_NOTICE,
  PAYMENT_TITLE, PLAN_ERROR, PLAN_HINT, errorMessage,
  paymentErrors, pendingSubtitle, planInvalid,
} from './adminCopy';
import { COPY as PERSON_COPY } from '../person/personCopy';
import { subscriptionShape } from './shapes';

const toValue = (plan) => ({
  cycleId: plan.cycleId,
  kind: plan.firstClass ? 'partial' : 'full',
  firstClass: plan.firstClass ?? '',
  classCount: plan.classCount ?? '',
});

const changed = (value, original) => value.kind !== original.kind
  || value.cycleId !== original.cycleId
  || (value.kind === 'partial'
    && (value.firstClass !== original.firstClass
      || Number(value.classCount) !== Number(original.classCount)));

const toPlan = (value) => (value.kind === 'partial'
  ? { cycleId: value.cycleId, firstClass: value.firstClass, classCount: Number(value.classCount) }
  : { cycleId: value.cycleId });

function ConfirmForm({
  row, asked, discounts, onConfirm, onUseDiscount, onCancel,
}) {
  const originals = row.plans.map(toValue);
  const [plans, setPlans] = useState(originals);
  // shortcut: the oldest open discount of the course; the others wait for later subscriptions.
  const discount = discountFor(discounts, row.plans.map((p) => p.courseId));
  const proposed = row.amount !== null && discount
    ? Math.max(0, row.amount - discount.amount) : row.amount;
  const [pending, setPending] = useState(false);
  const [payment, setPayment] = useState({
    amount: proposed === null ? '' : String(proposed), method: '', paidOn: todayInLima(new Date()),
  });
  const [errors, setErrors] = useState({});
  const [planErrors, setPlanErrors] = useState({});
  const [failure, setFailure] = useState(null);
  const [saving, setSaving] = useState(false);

  const adjusted = plans.some((value, index) => changed(value, originals[index]));
  // The discount covers the whole price: the agreed amount is 0 and no payment is asked.
  const free = !adjusted && discount !== null && proposed === 0;

  const retry = async () => {
    setSaving(true);
    await onUseDiscount({ agreementId: discount.id, subscriptionId: row.id });
    setSaving(false);
  };

  const submit = async (event) => {
    event.preventDefault();
    if (saving) return;
    setFailure(null);
    const found = free ? {} : paymentErrors(payment);
    const badPlans = Object.fromEntries(plans
      .map((value, index) => [index, planInvalid(value)])
      .filter(([, bad]) => bad)
      .map(([index]) => [index, { firstClass: PLAN_ERROR }]));
    setErrors(found);
    setPlanErrors(badPlans);
    if (Object.keys(found).length > 0 || Object.keys(badPlans).length > 0) return;
    const request = { id: row.id };
    if (!free) {
      request.payment = {
        amount: Number(payment.amount), method: payment.method, paidOn: payment.paidOn,
      };
    }
    // The agreed amount is never the first payment: a discount lowers the price (the field starts
    // at that figure), and an adjusted plan's agreed amount is the one typed.
    if (adjusted) request.amount = request.payment.amount;
    else if (discount && proposed !== null) request.amount = proposed;
    if (adjusted) request.plans = plans.map(toPlan);
    setSaving(true);
    const result = await onConfirm(request, discount);
    setSaving(false);
    if (result.discountPending) {
      setPending(true);
      setFailure(PERSON_COPY.discountPending);
    } else if (!result.ok) setFailure(errorMessage(result.code || RESULT_CODES.UNKNOWN));
  };

  return (
    <form className="admin-subscriptions__form" noValidate aria-label={CONFIRM_TITLE} onSubmit={submit}>
      <dl className="admin-subscriptions__facts">
        <dt>Pidió</dt>
        <dd>{asked.title}</dd>
      </dl>
      <section className="admin-subscriptions__section" aria-label="Plan">
        <h3 className="heading-xs">Plan</h3>
        <p className="field__hint">{PLAN_HINT}</p>
        {row.plans.map((plan, index) => (
          <PlanEditor
            key={plan.id ?? plan.cycleId}
            courseId={plan.courseId}
            value={plans[index]}
            error={planErrors[index]}
            onChange={(next) => setPlans(
              (previous) => previous.map((v, i) => (i === index ? next : v)),
            )}
          />
        ))}
      </section>
      <section className="admin-subscriptions__section" aria-label={PAYMENT_TITLE}>
        <h3 className="heading-xs">{PAYMENT_TITLE}</h3>
        {discount && (
          <p className="field__hint">
            {PERSON_COPY.discountNotice(discount)}
          </p>
        )}
        {adjusted && <p className="field__hint">{AMOUNT_HINT}</p>}
        {free
          ? <p className="field__hint">{FREE_NOTICE}</p>
          : <PaymentFields value={payment} onChange={setPayment} errors={errors} />}
      </section>
      {failure && <p className="admin-subscriptions__alert" role="alert">{failure}</p>}
      <SlideOverActions>
        {pending ? (
          <>
            <Button variant="primary" disabled={saving} onClick={retry}>{PERSON_COPY.discountRetry}</Button>
            <Button disabled={saving} onClick={onCancel}>{PERSON_COPY.discountDone}</Button>
          </>
        ) : (
          <>
            <Button type="submit" variant="primary" disabled={saving}>{CONFIRM_TITLE}</Button>
            <Button disabled={saving} onClick={onCancel}>{CANCEL}</Button>
          </>
        )}
      </SlideOverActions>
    </form>
  );
}

const askedShape = PropTypes.shape({ title: PropTypes.string, plan: PropTypes.string });

ConfirmForm.propTypes = {
  row: subscriptionShape.isRequired,
  asked: askedShape.isRequired,
  discounts: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  onConfirm: PropTypes.func.isRequired,
  onUseDiscount: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};

export default function ConfirmPanel({
  row = null, asked = { title: '', plan: '' }, discounts = [], onConfirm, onUseDiscount = undefined, onClose,
}) {
  return (
    <SlideOver
      open={Boolean(row)}
      title={CONFIRM_TITLE}
      subtitle={row && pendingSubtitle(row)}
      onClose={onClose}
    >
      {row && (
        <ConfirmForm
          key={row.id}
          row={row}
          asked={asked}
          discounts={discounts}
          onConfirm={onConfirm}
          onUseDiscount={onUseDiscount ?? (async () => ({ ok: true }))}
          onCancel={onClose}
        />
      )}
    </SlideOver>
  );
}

ConfirmPanel.propTypes = {
  row: subscriptionShape,
  asked: askedShape,
  discounts: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })),
  onConfirm: PropTypes.func.isRequired,
  onUseDiscount: PropTypes.func,
  onClose: PropTypes.func.isRequired,
};
