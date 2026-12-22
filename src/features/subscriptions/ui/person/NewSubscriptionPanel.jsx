/**
 * The admin's new subscription (S5, S6): a course, a package or a "Paquete personalizado", one
 * plan per course, the amount and an optional first payment. It is confirmed at once (source
 * admin). The amount is the cycle's or the package's price when every plan is full; a partial
 * plan or a custom package needs the agreed amount typed. Every error shows at once (S13); a
 * refusal of the service says in Spanish what it means and leaves the panel open.
 *
 * `courses` are `{ id, name }`, `cycles` the catalog's cycles (with `monthlyPrice`).
 */
import PropTypes from 'prop-types';
import {
  useEffect, useState,
} from 'react';

import {
  Button, Field, SegmentedControl, SlideOver, SlideOverActions,
} from '../../../../components';
import { todayInLima } from '../../../../shared/limaCalendar';
import useSubscriptionsAdmin from '../../composition/useSubscriptionsAdmin';
import { discountFor } from '../../domain/openDiscounts';
import PaymentFields from '../PaymentFields';
import PlanEditor from '../PlanEditor';
import {
  COPY, amountError, paymentErrors, refusalMessage,
} from './personCopy';

import './css/new-subscription.css';

const BLANK_PLAN = {
  cycleId: '', kind: 'full', firstClass: '', classCount: '',
};
const blankPayment = () => ({ amount: '', method: '', paidOn: todayInLima(new Date()) });
const isCount = (n) => Number.isInteger(n) && n >= 1;

const toPlan = (p) => (p.kind === 'partial'
  ? { cycleId: p.cycleId, firstClass: p.firstClass, classCount: Number(p.classCount) }
  : { cycleId: p.cycleId });

function planError(p) {
  const e = {};
  if (!p.cycleId) e.cycleId = 'Elige el ciclo.';
  if (p.kind === 'partial') {
    if (!p.firstClass) e.firstClass = 'Elige la primera clase.';
    if (!isCount(Number(p.classCount)) || p.classCount === '') {
      e.classCount = 'Escribe cuántas clases, de 1 hasta las que tiene el ciclo.';
    }
  }
  return Object.keys(e).length ? e : null;
}

function Form({
  personId, courses, cycles, discounts, onUseDiscount, onClose, onCreated,
}) {
  const admin = useSubscriptionsAdmin();
  const [origin, setOrigin] = useState('course');
  const [courseId, setCourseId] = useState('');
  const [packageId, setPackageId] = useState('');
  const [picked, setPicked] = useState([]);
  const [plans, setPlans] = useState({});
  const [amount, setAmount] = useState('');
  const [payNow, setPayNow] = useState(false);
  const [payment, setPayment] = useState(blankPayment);
  const [packages, setPackages] = useState([]);
  const [errors, setErrors] = useState({});
  const [refusal, setRefusal] = useState('');
  const [saving, setSaving] = useState(false);
  // Set when the subscription exists but its discount could not be marked as used.
  const [unmarked, setUnmarked] = useState(null);

  useEffect(() => {
    let live = true;
    admin.listPackages().then((r) => { if (live && r.ok) setPackages(r.data); });
    return () => { live = false; };
  }, [admin]);

  const pack = packages.find((p) => p.id === packageId);
  let courseIds = picked.filter((id) => courses.some((c) => c.id === id));
  if (origin === 'course') courseIds = courseId ? [courseId] : [];
  if (origin === 'package') courseIds = pack?.courseIds ?? [];
  const planOf = (id) => plans[id] ?? BLANK_PLAN;
  const partial = courseIds.some((id) => planOf(id).kind === 'partial');
  const needsAmount = origin === 'custom' || partial;
  const nameOf = (id) => courses.find((c) => c.id === id)?.name ?? '';

  let price = null;
  if (!needsAmount && origin === 'package') price = pack?.monthlyPrice ?? null;
  if (!needsAmount && origin === 'course') {
    price = cycles.find((c) => c.id === planOf(courseId).cycleId)?.monthlyPrice ?? null;
  }
  let priceNote = null;
  if (price !== null) priceNote = origin === 'package' ? COPY.packagePrice(price) : COPY.fullCyclePrice(price);
  // shortcut: the oldest open discount of a chosen course; the others wait for later subscriptions.
  const discount = discountFor(discounts, courseIds);
  const typed = amount === '' ? null : Number(amount);
  const base = needsAmount ? typed : price;
  const discounted = discount && base !== null ? Math.max(0, base - discount.amount) : base;
  let amountHint;
  if (needsAmount) amountHint = origin === 'custom' ? COPY.customAmountHint : COPY.partialAmountHint;

  const togglePay = (on) => {
    setPayNow(on);
    if (on && payment.amount === '') {
      setPayment({ ...payment, amount: String(discounted ?? '') });
    }
  };

  const validate = () => {
    const next = {};
    if (origin === 'course' && !courseId) next.origin = COPY.pickCourse;
    if (origin === 'package' && !packageId) next.origin = COPY.pickPackage;
    if (origin === 'custom' && courseIds.length < 2) next.origin = COPY.pickTwoCourses;
    const planErrors = Object.fromEntries(courseIds
      .map((id) => [id, planError(planOf(id))]).filter(([, e]) => e));
    if (Object.keys(planErrors).length) next.plans = planErrors;
    if (needsAmount && amountError(amount)) next.amount = amountError(amount);
    if (payNow) {
      const p = paymentErrors(payment);
      if (Object.keys(p).length) next.payment = p;
    }
    return next;
  };

  const submit = async (event) => {
    event.preventDefault();
    setRefusal('');
    const found = validate();
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    const result = await admin.create({
      personId,
      origin,
      ...(origin === 'package' ? { packageId } : {}),
      plans: courseIds.map((id) => toPlan(planOf(id))),
      ...(discount ? { amount: discounted } : {}),
      ...(!discount && needsAmount ? { amount: Number(amount) } : {}),
      ...(payNow ? {
        payment: {
          amount: Number(payment.amount), method: payment.method, paidOn: payment.paidOn,
        },
      } : {}),
    });
    if (!result.ok) {
      setSaving(false);
      setRefusal(refusalMessage(result.code));
      return;
    }
    // Two calls, not one transaction: if the second fails the discount stays open (no money lost).
    const ids = discount ? { agreementId: discount.id, subscriptionId: result.data.id } : null;
    const used = ids ? await onUseDiscount(ids) : null;
    setSaving(false);
    if (used && !used.ok) {
      setUnmarked(ids);
      setRefusal(COPY.discountPending);
    } else onCreated();
  };

  const retry = async () => {
    setSaving(true);
    const used = await onUseDiscount(unmarked);
    setSaving(false);
    if (used.ok) onCreated();
  };

  const select = (label, value, set, options, error) => (
    <Field label={label} error={error}>
      {({ id, describedBy, invalid }) => (
        <select
          id={id}
          className="field__control"
          value={value}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          onChange={(e) => set(e.target.value)}
        >
          <option value="">{COPY.choose}</option>
          {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
        </select>
      )}
    </Field>
  );

  return (
    <form className="new-subscription" onSubmit={submit} noValidate>
      <SegmentedControl
        legend={COPY.origin}
        options={COPY.originOptions}
        value={origin}
        onChange={(v) => { setOrigin(v); setErrors({}); }}
      />
      {origin === 'course' && select(
        COPY.course,
        courseId,
        setCourseId,
        courses.map((c) => [c.id, c.name]),
        errors.origin,
      )}
      {origin === 'package' && (
        <>
          {select(
            COPY.pack,
            packageId,
            setPackageId,
            packages.map((p) => [p.id, COPY.packageOption(p)]),
            errors.origin,
          )}
          <p className="plan-editor__note">{COPY.packageHint}</p>
        </>
      )}
      {origin === 'custom' && (
        <fieldset className="new-subscription__section">
          <legend className="field__label">{COPY.customCourses}</legend>
          {courses.map((c) => (
            <label
              key={c.id}
              className="new-subscription__check"
              htmlFor={`new-subscription-course-${c.id}`}
            >
              <input
                id={`new-subscription-course-${c.id}`}
                type="checkbox"
                checked={picked.includes(c.id)}
                onChange={(e) => setPicked(e.target.checked
                  ? [...picked, c.id] : picked.filter((id) => id !== c.id))}
              />
              {c.name}
            </label>
          ))}
          {errors.origin && <p className="field__error" role="alert">{errors.origin}</p>}
        </fieldset>
      )}
      {origin === 'package' && courseIds.length > 0 && <h3 className="new-subscription__title">{COPY.packageCourses}</h3>}
      {origin !== 'package' && courseIds.length > 0 && <h3 className="new-subscription__title">{COPY.cyclePlan}</h3>}
      {courseIds.map((id) => (
        <div className={origin === 'course' ? '' : 'new-subscription__plan'} key={id}>
          {origin !== 'course' && <h4 className="new-subscription__course">{nameOf(id)}</h4>}
          <PlanEditor
            courseId={id}
            value={planOf(id)}
            error={errors.plans?.[id]}
            onChange={(next) => setPlans({ ...plans, [id]: next })}
          />
        </div>
      ))}
      <fieldset className="new-subscription__section">
        <legend className="new-subscription__title">{COPY.paymentTitle}</legend>
        {discount && <p className="plan-editor__note">{COPY.discountNotice(discount)}</p>}
        {priceNote && (
          <p className="plan-editor__note">
            {priceNote}
            {discount && discounted !== null && COPY.discountTotal(discounted)}
          </p>
        )}
        {discount && needsAmount && <p className="plan-editor__note">{COPY.discountOnTyped}</p>}
        {needsAmount && (
          <Field label={COPY.agreedAmount} hint={amountHint} error={errors.amount}>
            {({ id, describedBy, invalid }) => (
              <input
                id={id}
                className="field__control"
                type="number"
                min="0"
                step="0.01"
                value={amount}
                aria-describedby={describedBy}
                aria-invalid={invalid}
                onChange={(e) => setAmount(e.target.value)}
              />
            )}
          </Field>
        )}
        <label className="new-subscription__check" htmlFor="new-subscription-pay-now">
          <input id="new-subscription-pay-now" type="checkbox" checked={payNow} onChange={(e) => togglePay(e.target.checked)} />
          {COPY.payNow}
        </label>
        {payNow && <PaymentFields value={payment} errors={errors.payment} onChange={setPayment} />}
      </fieldset>
      {refusal && <p className="text-md new-subscription__alert" role="alert">{refusal}</p>}
      <SlideOverActions>
        {unmarked ? (
          <>
            <Button variant="primary" disabled={saving} onClick={retry}>{COPY.discountRetry}</Button>
            <Button disabled={saving} onClick={onCreated}>{COPY.discountDone}</Button>
          </>
        ) : (
          <>
            <Button variant="primary" type="submit" disabled={saving}>
              {saving ? COPY.saving : COPY.create}
            </Button>
            <Button onClick={onClose}>{COPY.cancel}</Button>
          </>
        )}
      </SlideOverActions>
    </form>
  );
}

const listShape = PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired }));

const discountsShape = PropTypes.arrayOf(PropTypes.shape({
  id: PropTypes.string.isRequired,
  courseId: PropTypes.string.isRequired,
  amount: PropTypes.number.isRequired,
  date: PropTypes.string,
}));

Form.propTypes = {
  personId: PropTypes.string.isRequired,
  courses: listShape.isRequired,
  cycles: listShape.isRequired,
  discounts: discountsShape.isRequired,
  onUseDiscount: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
  onCreated: PropTypes.func.isRequired,
};

export default function NewSubscriptionPanel({
  open, personId, personName = undefined, courses, cycles, discounts = [],
  onUseDiscount = undefined, onClose, onCreated,
}) {
  return (
    <SlideOver open={open} title={COPY.panelTitle} subtitle={personName} onClose={onClose}>
      <Form
        personId={personId}
        courses={courses}
        cycles={cycles}
        discounts={discounts}
        onUseDiscount={onUseDiscount ?? (async () => ({ ok: true }))}
        onClose={onClose}
        onCreated={onCreated}
      />
    </SlideOver>
  );
}

NewSubscriptionPanel.propTypes = {
  open: PropTypes.bool.isRequired,
  personId: PropTypes.string.isRequired,
  personName: PropTypes.string,
  courses: listShape.isRequired,
  cycles: listShape.isRequired,
  discounts: discountsShape,
  onUseDiscount: PropTypes.func,
  onClose: PropTypes.func.isRequired,
  onCreated: PropTypes.func.isRequired,
};
