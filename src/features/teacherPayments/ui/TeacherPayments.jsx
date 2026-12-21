/**
 * Pagos a profesores (odd/tasks/teacher-payments S3-S7): what each teacher
 * taught in a month next to what the academy paid them. It never computes an
 * amount owed. The list and the side panel share the chosen month. A month shows
 * only its own figures: the answer for a month already left is dropped.
 */
import {
  useCallback, useEffect, useRef, useState,
} from 'react';

import {
  AdminPage, PageState, SegmentedControl, SlideOver, useAdminBar,
} from '../../../components';
import { RESULT_CODES } from '../../../shared/backend/resultCodes';
import { todayInLima } from '../../../shared/limaCalendar';
import useWide from '../../rentals/ui/useWide';
import useTeacherPayments from '../composition/useTeacherPayments';
import { groupMonth, monthRange, monthsOffered } from '../domain/teacherMonth';
import TeacherList from './TeacherList';
import TeacherPanel from './TeacherPanel';
import * as copy from './teacherPaymentsCopy';

import './css/teacher-payments.css';

export default function TeacherPayments() {
  const { admin, catalog } = useTeacherPayments();
  const inBar = useAdminBar();
  const wide = useWide();
  const today = todayInLima(new Date());
  const offered = monthsOffered(today);
  const [month, setMonth] = useState(offered[1]);
  const [loaded, setLoaded] = useState(null);
  // The panel keeps its teacher while it slides out.
  const [panel, setPanel] = useState({ open: false, id: null, name: '' });
  const wanted = useRef(month);
  const ticket = useRef(0);
  wanted.current = month;

  const load = useCallback(async () => {
    ticket.current += 1;
    const mine = ticket.current;
    const asked = wanted.current;
    const results = await Promise.all([
      catalog.loadCatalog(), admin.listTaughtClasses(monthRange(asked)), admin.listPayments(asked),
    ]);
    if (mine !== ticket.current) return;
    if (results.every((result) => result.ok)) {
      const [rows, classes, payments] = results.map((result) => result.data);
      setLoaded({
        month: asked,
        ...groupMonth({
          catalog: rows, classes, payments, words: copy,
        }),
      });
    } else {
      setLoaded({ month: asked, failed: true });
    }
  }, [admin, catalog]);

  useEffect(() => {
    if (admin && catalog) load();
  }, [admin, catalog, load, month]);

  if (!admin || !catalog) return null;

  const data = loaded?.month === month ? loaded : null;
  const months = offered.map((value) => ({ value, label: copy.monthOption(value) }));
  const { from, to } = monthRange(month);
  const note = month === offered[1] ? copy.upToToday(today) : copy.wholeMonth(from, to);

  const retry = () => { setLoaded(null); load(); };
  const writeThenLoad = async (call) => {
    const result = await call();
    // A payment that is gone means the list on screen is old.
    if (result.ok || result.code === RESULT_CODES.NOT_FOUND) await load();
    return result;
  };
  const chooser = (
    <div className="teacher-payments__months">
      <SegmentedControl
        legend={copy.MONTHS_LEGEND}
        options={months}
        value={month}
        onChange={setMonth}
      />
    </div>
  );
  const state = () => {
    if (data?.failed) return <PageState kind="error" message={copy.LOAD_ERROR} onRetry={retry} />;
    return data ? null : <PageState kind="loading" message={copy.LOADING} />;
  };

  const row = data?.rows?.find((item) => item.id === panel.id);

  return (
    <AdminPage title={copy.TITLE} description={inBar ? copy.PHONE_SUBTITLE : copy.LEAD}>
      <div className="teacher-payments__top">
        {chooser}
        <p className="teacher-payments__muted">{note}</p>
      </div>
      {state() ?? (
        <TeacherList
          data={data}
          wide={wide}
          onOpen={({ id, name }) => setPanel({ open: true, id, name })}
        />
      )}
      <SlideOver
        open={panel.open}
        title={copy.panelTitle(panel.name)}
        subtitle={copy.PANEL_SUBTITLE}
        onClose={() => setPanel((previous) => ({ ...previous, open: false }))}
      >
        <div className="teacher-panel">
          {chooser}
          {state()}
          {row && !data.failed && (
            <TeacherPanel
              key={`${row.id}|${month}`}
              row={row}
              month={month}
              note={note}
              today={today}
              wide={wide}
              onAdd={(fields) => writeThenLoad(
                () => admin.addPayment({ ...fields, teacherId: row.id, month }),
              )}
              onRemove={(id) => writeThenLoad(() => admin.removePayment(id))}
              onClose={() => setPanel((previous) => ({ ...previous, open: false }))}
            />
          )}
        </div>
      </SlideOver>
    </AdminPage>
  );
}
