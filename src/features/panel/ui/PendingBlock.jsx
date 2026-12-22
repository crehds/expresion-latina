/** What waits for the admin: each row opens the screen that solves it; a zero row is not shown. */
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { useBlock } from '../composition/usePanel';
import { pendingAgreements } from '../domain/panel';
import PanelBlock from './PanelBlock';
import * as copy from './panelCopy';

export default function PendingBlock({ services, wide }) {
  const {
    panelAdmin, loadCatalog, coursesAdmin, subscriptionsAdmin, singleClassesAdmin,
  } = services;
  const block = useBlock(
    'pending',
    () => [
      panelAdmin.pending(), loadCatalog(), coursesAdmin.listAgreements(),
      subscriptionsAdmin.listDetails({}), panelAdmin.postponementMisses(),
      singleClassesAdmin.list('past'), singleClassesAdmin.list('upcoming'),
    ],
    (pending, rows, agreements, subscriptions, misses, past, upcoming) => {
      const courses = pendingAgreements({
        rows, agreements, misses, subscriptions,
      });
      return [
        {
          key: 'enrollments',
          count: pending.enrollments,
          title: copy.enrollmentsTitle(pending.enrollments),
          detail: pending.oldestDay && copy.oldestLine(pending.oldestDay),
          to: '/admin/subscriptions',
          action: copy.SEE_ENROLLMENTS,
        },
        ...courses.map((course) => ({
          key: course.courseId,
          count: course.count,
          title: copy.agreementsTitle(course.count),
          detail: copy.agreementsLine(course.name, course.dates),
          to: course.to,
          action: copy.seeAgreements(course.count),
        })),
        ...[...past, ...upcoming].map((single) => ({
          key: single.id,
          count: single.owed,
          title: copy.agreementsTitle(single.owed),
          detail: copy.singleAgreementsLine(single.name, single.day),
          to: `/admin/single-classes/${single.id}`,
          action: copy.seeAgreements(single.owed),
        })),
        {
          key: 'duplicates',
          count: pending.duplicates,
          title: copy.duplicatesTitle(pending.duplicates),
          detail: pending.duplicateName
            && copy.duplicatesLine(pending.duplicateName, pending.duplicates),
          to: '/admin/people',
          action: copy.SEE_PEOPLE,
        },
      ].filter((row) => row.count > 0);
    },
  );

  return (
    <PanelBlock title={copy.PENDING} level={2} block={block} what="los pendientes">
      {(rows) => (rows.length === 0 ? <p className="panel-block__body">{copy.NOTHING_PENDING}</p> : (
        <ul className="panel-list">
          {rows.map((row) => {
            const text = (
              <>
                <span className="panel-pending__count">{row.count}</span>
                <span className="panel-list__text">
                  <strong>{row.title}</strong>
                  <span className="panel__muted">{row.detail}</span>
                </span>
              </>
            );
            // On a phone the whole row is the link, as on the mockup.
            return (
              <li key={row.key}>
                {wide ? (
                  <div className="panel-list__row">
                    {text}
                    <Link className="button button--secondary button--sm" to={row.to}>{row.action}</Link>
                  </div>
                ) : (
                  <Link className="panel-list__row panel-list__row--link" to={row.to}>
                    {text}
                    <span className="panel-list__chevron" aria-hidden="true">›</span>
                  </Link>
                )}
              </li>
            );
          })}
        </ul>
      ))}
    </PanelBlock>
  );
}

PendingBlock.propTypes = {
  services: PropTypes.shape({
    panelAdmin: PropTypes.shape({
      pending: PropTypes.func, postponementMisses: PropTypes.func,
    }),
    loadCatalog: PropTypes.func,
    coursesAdmin: PropTypes.shape({ listAgreements: PropTypes.func }),
    subscriptionsAdmin: PropTypes.shape({ listDetails: PropTypes.func }),
    singleClassesAdmin: PropTypes.shape({ list: PropTypes.func }),
  }).isRequired,
  wide: PropTypes.bool.isRequired,
};
