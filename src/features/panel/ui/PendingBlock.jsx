/** What waits for the admin: each row opens the screen that solves it; a zero row is not shown. */
import PropTypes from 'prop-types';
import { Link } from 'react-router-dom';

import { useBlock } from '../composition/usePanel';
import { pendingAgreements } from '../domain/panel';
import PanelBlock from './PanelBlock';
import * as copy from './panelCopy';

export default function PendingBlock({ services, wide }) {
  const {
    panelAdmin, loadCatalog, coursesAdmin, subscriptionsAdmin,
  } = services;
  const block = useBlock(
    'pending',
    () => [
      panelAdmin.pending(), loadCatalog(), coursesAdmin.listAgreements(),
      subscriptionsAdmin.listDetails({}),
    ],
    async (pending, rows, agreements, subscriptions) => {
      const marked = await Promise.all(
        rows.classPostponements.map((m) => coursesAdmin.listPostponementMisses(m.id)),
      );
      if (marked.some((r) => !r.ok)) throw new Error('unread marks');
      const misses = new Map(rows.classPostponements.map((m, i) => [m.id, marked[i].data]));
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
          action: copy.SEE_AGREEMENT,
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
                  <Link className="panel-list__row panel-list__row--link" to={row.to} aria-label={`${row.count} ${row.title}. ${row.action}`}>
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
    panelAdmin: PropTypes.shape({ pending: PropTypes.func }),
    loadCatalog: PropTypes.func,
    coursesAdmin: PropTypes.shape({
      listAgreements: PropTypes.func, listPostponementMisses: PropTypes.func,
    }),
    subscriptionsAdmin: PropTypes.shape({ listDetails: PropTypes.func }),
  }).isRequired,
  wide: PropTypes.bool.isRequired,
};
