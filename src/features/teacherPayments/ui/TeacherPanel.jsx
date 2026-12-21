/**
 * The panel of one teacher's month: the classes they taught, the ones of theirs
 * someone else gave, the payments and the form to record one. Its parts are
 * direct children of the panel's body, so the form's bar sticks over all of it.
 */
import PropTypes from 'prop-types';

import { PaymentForm, PaymentList } from '../../../components';
import { toCents } from '../../rentals/domain/rent';
import * as copy from './teacherPaymentsCopy';

// Commas as decimals too, and at most two: what a payment can hold.
const parseAmount = (text) => (/^\d+([.,]\d{1,2})?$/.test(text.trim()) ? Number(text.trim().replace(',', '.')) : NaN);
const formCopy = { ...copy, AMOUNT_INVALID: copy.TEACHER_AMOUNT_INVALID };

function Notes({ group }) {
  const moved = group.classes.filter((item) => item.originalDate);
  const taken = group.classes.filter((item) => item.titularName);
  // One line says it all when every date of the group replaced the same titular.
  const sameTitular = taken.length === group.classes.length
    && new Set(taken.map((item) => item.titularId)).size === 1;
  let replaced = taken.map((item) => [`${item.date}${item.startsAt}`, copy.titularOn(item.date, item.titularName)]);
  if (sameTitular) replaced = [['all', copy.titular(taken[0].titularName)]];
  const line = (key, pill, text) => (
    <span key={key} className="teacher-panel__note">
      <span className="teacher-panel__pill">{pill}</span>
      <span>{text}</span>
    </span>
  );
  return (
    <>
      {moved.map((item) => line(`moved-${item.date}${item.startsAt}`, copy.POSTPONED, copy.wasThe(item.date, item.originalDate)))}
      {replaced.map(([key, text]) => line(`taken-${key}`, copy.REPLACEMENT, text))}
      {group.kind === 'single' && <span className="teacher-panel__note">{copy.SINGLE_CLASS}</span>}
    </>
  );
}

export default function TeacherPanel({
  row, month, note, today, wide, onAdd, onRemove, onClose,
}) {
  const name = copy.monthName(month);
  return (
    <>
      <section className="teacher-panel__section">
        <div>
          <h3 className="payments__title">{copy.TAUGHT_TITLE}</h3>
          <p className="teacher-payments__muted">{note}</p>
        </div>
        <dl className="teacher-panel__tiles">
          <div>
            <dt>{copy.FROM_COURSES}</dt>
            <dd>{row.courseCount ? copy.classes(row.courseCount) : copy.NONE}</dd>
          </div>
          <div>
            <dt>{copy.SINGLE_TILE}</dt>
            <dd>{copy.singles(row.singleCount, row.singleMinutes)}</dd>
          </div>
        </dl>
        {row.groups.length > 0 && (
          <ul className="teacher-panel__groups" aria-label={copy.taughtLabel(name)}>
            {row.groups.map((group) => (
              <li key={group.key}>
                <span className="teacher-panel__head">
                  <strong>{group.name}</strong>
                  <span>
                    {group.kind === 'single'
                      ? copy.duration(group.classes[0].minutes)
                      : copy.classes(group.classes.length)}
                  </span>
                </span>
                <ul className="teacher-panel__dates" aria-label={copy.datesLabel(group.name, name)}>
                  {group.classes.map((item) => (
                    <li key={`${item.date}${item.startsAt}`}>
                      {group.kind === 'single'
                        ? copy.chipOfSingle(item.date, item.startsAt, item.endsAt)
                        : copy.shortDay(item.date)}
                    </li>
                  ))}
                </ul>
                <Notes group={group} />
              </li>
            ))}
          </ul>
        )}
      </section>
      {row.notCounted.length > 0 && (
        <section className="payments__section">
          <h3 className="payments__title">{copy.NOT_COUNTED}</h3>
          <p className="teacher-payments__muted">{copy.notCountedHint(row.name)}</p>
          <ul className="teacher-panel__groups teacher-panel__groups--out" aria-label={copy.NOT_COUNTED_LABEL}>
            {row.notCounted.map((item) => (
              <li key={`${item.courseId}${item.date}${item.startsAt}`}>
                <span className="teacher-panel__head">
                  <strong>{item.name}</strong>
                  <span>{copy.shortDay(item.date)}</span>
                </span>
                <span className="teacher-panel__note">
                  <span className="teacher-panel__pill">{copy.REPLACEMENT}</span>
                  <span>{copy.taughtBy(item.teacherName)}</span>
                </span>
                {item.replacementNote && <span className="teacher-panel__note">{copy.reason(item.replacementNote)}</span>}
              </li>
            ))}
          </ul>
        </section>
      )}
      <PaymentList
        title={copy.paymentsOf(name)}
        payments={row.payments}
        paidCents={row.paidCents}
        wide={wide}
        copy={copy}
        onRemove={onRemove}
      />
      {/* A new form after each payment, so nothing of the recorded one stays. */}
      <PaymentForm
        key={row.payments.length}
        title={copy.registerIn(name)}
        copy={formCopy}
        today={today}
        placeholder={copy.AMOUNT_PLACEHOLDER}
        parseAmount={parseAmount}
        help={() => copy.TEACHER_AMOUNT_HINT}
        willBe={(amount) => copy.willBeOrPaid(row.paidCents, toCents(parseAmount(amount) || 0))}
        onAdd={onAdd}
        onClose={onClose}
      />
    </>
  );
}

const classShape = PropTypes.shape({
  date: PropTypes.string,
  startsAt: PropTypes.string,
  endsAt: PropTypes.string,
  originalDate: PropTypes.string,
  titularId: PropTypes.string,
  titularName: PropTypes.string,
  teacherName: PropTypes.string,
  replacementNote: PropTypes.string,
});

Notes.propTypes = {
  group: PropTypes.shape({
    kind: PropTypes.string,
    classes: PropTypes.arrayOf(classShape),
  }).isRequired,
};

TeacherPanel.propTypes = {
  row: PropTypes.shape({
    name: PropTypes.string,
    courseCount: PropTypes.number,
    singleCount: PropTypes.number,
    singleMinutes: PropTypes.number,
    paidCents: PropTypes.number,
    payments: PropTypes.arrayOf(PropTypes.shape({})),
    groups: PropTypes.arrayOf(PropTypes.shape({})),
    notCounted: PropTypes.arrayOf(classShape),
  }).isRequired,
  month: PropTypes.string.isRequired,
  note: PropTypes.string.isRequired,
  today: PropTypes.string.isRequired,
  wide: PropTypes.bool.isRequired,
  onAdd: PropTypes.func.isRequired,
  onRemove: PropTypes.func.isRequired,
  onClose: PropTypes.func.isRequired,
};
