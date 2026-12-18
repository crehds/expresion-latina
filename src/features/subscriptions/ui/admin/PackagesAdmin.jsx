/**
 * Paquetes (S6): the packages the admin builds, each with several courses in a full plan for a
 * price per month. A package with subscriptions cannot be deleted (IN_USE). After every write the
 * list is read again. A custom package ("Paquete personalizado") is not listed here.
 */
import { useCallback, useEffect, useState } from 'react';

import {
  AdminPage, Button, DataTable, PageState, RowActions, SlideOver,
} from '../../../../components';
import { summaryCycle } from '../../../catalog/ui/CoursesAdminData';
import { todayInLima } from '../../../../shared/limaCalendar';
import useSubscriptionsAdmin from '../../composition/useSubscriptionsAdmin';
import { formatSoles } from '../subscriptionsCopy';
import PackageForm from './PackageForm';
import {
  DELETE, EDIT, EDIT_PACKAGE, LOADING, LOAD_ERROR, NEW_PACKAGE, NO_PACKAGES, PACKAGES_HINT,
  PACKAGES_TITLE, PACKAGE_COLUMNS, confirmDeletePackage, errorMessage, packagesSummary,
  separately, subscriptionsCount,
} from './adminCopy';
import useCoursesCatalog from './useCoursesCatalog';

import '../../../../pages/Admin/css/admin-packages.css';

export default function PackagesAdmin() {
  const admin = useSubscriptionsAdmin();
  const catalog = useCoursesCatalog();
  const [data, setData] = useState(null);
  const [failed, setFailed] = useState(false);
  const [panel, setPanel] = useState({ open: false, target: null });
  const [message, setMessage] = useState(null);

  const load = useCallback(async () => {
    setFailed(false);
    const [packages, details] = await Promise.all([admin.listPackages(), admin.listDetails()]);
    if (packages.ok && details.ok) {
      setData({ packages: packages.data, subscriptions: details.data });
    } else {
      setFailed(true);
    }
  }, [admin]);

  useEffect(() => {
    if (admin) load();
  }, [admin, load]);

  if (!admin) return null;
  if (failed || catalog.status === 'error' || !data || catalog.status === 'loading') {
    return (
      <AdminPage title={PACKAGES_TITLE}>
        {failed || catalog.status === 'error'
          ? <PageState kind="error" message={LOAD_ERROR} onRetry={() => { load(); catalog.reload(); }} />
          : <PageState kind="loading" message={LOADING} />}
      </AdminPage>
    );
  }

  const today = todayInLima(new Date());
  const courseOf = (id) => catalog.courses.find((c) => c.id === id);
  // A course's monthly price today: the cycle that covers today, else the next, else the last.
  const priceOf = (id) => {
    const course = courseOf(id);
    return course ? summaryCycle(course.cycles, today)?.monthlyPrice ?? null : null;
  };
  const apart = (pack) => pack.courseIds.reduce((total, id) => total + (priceOf(id) ?? 0), 0);
  const activeCount = (pack) => data.subscriptions
    .filter((s) => s.packageId === pack.id && s.status === 'confirmed').length;

  const editing = data.packages.find((p) => p.id === panel.target);
  const open = (target) => { setMessage(null); setPanel({ open: true, target }); };
  const close = () => setPanel((previous) => ({ ...previous, open: false }));

  const save = async (fields) => {
    const result = await admin.savePackage(fields);
    if (result.ok) {
      close();
      await load();
    }
    return result;
  };

  const remove = async (pack) => {
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(confirmDeletePackage(pack.name))) return;
    setMessage(null);
    const result = await admin.deletePackage(pack.id);
    if (result.ok) await load();
    else setMessage(errorMessage(result.code));
  };

  const columns = [
    { key: 'name', header: PACKAGE_COLUMNS.name, render: (pack) => <span className="admin-packages__name">{pack.name}</span> },
    {
      key: 'courses',
      header: PACKAGE_COLUMNS.courses,
      render: (pack) => (
        <span className="admin-packages__courses-list">
          {pack.courseIds.map((id) => <span key={id}>{courseOf(id)?.name ?? id}</span>)}
        </span>
      ),
    },
    {
      key: 'price',
      header: PACKAGE_COLUMNS.price,
      align: 'end',
      render: (pack) => (
        <span className="admin-packages__courses-list admin-packages__price">
          <span className="admin-packages__name">{formatSoles(pack.monthlyPrice)}</span>
          <span className="field__hint">{separately(apart(pack))}</span>
        </span>
      ),
    },
    {
      key: 'subscriptions',
      header: PACKAGE_COLUMNS.subscriptions,
      render: (pack) => (
        <span className={`admin-packages__chip${activeCount(pack) > 0 ? ' admin-packages__chip--active' : ''}`}>
          {subscriptionsCount(activeCount(pack))}
        </span>
      ),
    },
    {
      key: 'actions',
      header: PACKAGE_COLUMNS.actions,
      align: 'end',
      render: (pack) => (
        <RowActions>
          <Button size="sm" aria-label={`${EDIT} ${pack.name}`} onClick={() => open(pack.id)}>{EDIT}</Button>
          <Button size="sm" variant="ghost" aria-label={`${DELETE} ${pack.name}`} onClick={() => remove(pack)}>{DELETE}</Button>
        </RowActions>
      ),
    },
  ];

  return (
    <AdminPage
      title={PACKAGES_TITLE}
      description={packagesSummary(data.packages.length)}
      actions={<Button variant="primary" data-creates onClick={() => open(null)}>{NEW_PACKAGE}</Button>}
    >
      {message && <p className="admin-packages__hint" role="alert">{message}</p>}
      {data.packages.length === 0 ? (
        <PageState kind="empty" message={NO_PACKAGES} />
      ) : (
        <DataTable
          stacked
          caption={PACKAGES_TITLE}
          columns={columns}
          rows={data.packages}
          rowKey={(pack) => pack.id}
          emptyMessage={NO_PACKAGES}
        />
      )}
      <p className="admin-packages__hint">{PACKAGES_HINT}</p>
      <SlideOver open={panel.open} title={editing ? EDIT_PACKAGE : NEW_PACKAGE} onClose={close}>
        <PackageForm
          key={panel.target ?? 'new'}
          initial={editing}
          courses={catalog.courses}
          priceOf={priceOf}
          onSave={save}
          onCancel={close}
        />
      </SlideOver>
    </AdminPage>
  );
}
