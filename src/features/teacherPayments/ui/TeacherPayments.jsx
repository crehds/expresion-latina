/**
 * Pagos a profesores (odd/tasks/teacher-payments S3-S7): what each teacher
 * taught in a month next to what the academy paid them. It never computes an
 * amount owed. The side panel opens in the list's month and changes its own alone.
 * Each month keeps its own figures, so a late answer never shows under another.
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
  // What each month holds: its grouped figures, or `failed`.
  const [loaded, setLoaded] = useState({});
  // The panel keeps its teacher while it slides out.
  const [panel, setPanel] = useState({
    open: false, id: null, name: '', month,
  });
  const tickets = useRef({});

  const load = useCallback(async (asked) => {
    const mine = (tickets.current[asked] ?? 0) + 1;
    tickets.current[asked] = mine;
    const results = await Promise.all([
      catalog.loadCatalog(), admin.listTaughtClasses(monthRange(asked)), admin.listPayments(asked),
    ]);
    if (mine !== tickets.current[asked]) return;
    let figures = { failed: true };
    if (results.every((result) => result.ok)) {
      const [rows, classes, payments] = results.map((result) => result.data);
      figures = {
        month: asked,
        ...groupMonth({
          catalog: rows, classes, payments, words: copy,
        }),
      };
    }
    setLoaded((previous) => ({ ...previous, [asked]: figures }));
  }, [admin, catalog]);

  useEffect(() => {
    if (admin && catalog) load(month);
  }, [admin, catalog, load, month]);

  if (!admin || !catalog) return null;

  const months = offered.map((value) => ({ value, label: copy.monthOption(value) }));
  const noteOf = (value) => {
    const { from, to } = monthRange(value);
    return value === offered[1] ? copy.upToToday(today) : copy.wholeMonth(from, to);
  };
  const chooser = (value, onChange) => (
    <div className="teacher-payments__months">
      <SegmentedControl
        legend={copy.MONTHS_LEGEND}
        options={months}
        value={value}
        onChange={onChange}
      />
    </div>
  );
  const retry = (value) => {
    setLoaded((previous) => ({ ...previous, [value]: undefined }));
    load(value);
  };
  /** What to say instead of the month's figures while there are none. */
  const stateOf = (value) => {
    if (loaded[value]?.failed) return <PageState kind="error" message={copy.LOAD_ERROR} onRetry={() => retry(value)} />;
    return loaded[value] ? null : <PageState kind="loading" message={copy.LOADING} />;
  };
  const writeThenLoad = async (call) => {
    const result = await call();
    // A payment that is gone means the figures on screen are old.
    if (result.ok || result.code === RESULT_CODES.NOT_FOUND) await load(panel.month);
    return result;
  };
  const choosePanelMonth = (value) => {
    setPanel((previous) => ({ ...previous, month: value }));
    load(value);
  };
  const closePanel = () => setPanel((previous) => ({ ...previous, open: false }));

  const row = loaded[panel.month]?.rows?.find((item) => item.id === panel.id);

  return (
    <AdminPage title={copy.TITLE} description={inBar ? copy.PHONE_SUBTITLE : copy.LEAD}>
      <div className="teacher-payments__top">
        {chooser(month, setMonth)}
        <p className="teacher-payments__muted">{noteOf(month)}</p>
      </div>
      {stateOf(month) ?? (
        <TeacherList
          data={loaded[month]}
          wide={wide}
          onOpen={({ id, name }) => setPanel({
            open: true, id, name, month,
          })}
        />
      )}
      <SlideOver
        open={panel.open}
        title={copy.panelTitle(panel.name)}
        subtitle={copy.PANEL_SUBTITLE}
        onClose={closePanel}
      >
        <div className="teacher-panel">
          {chooser(panel.month, choosePanelMonth)}
          {stateOf(panel.month)}
          {row && (
            <TeacherPanel
              key={`${row.id}|${panel.month}`}
              row={row}
              month={panel.month}
              note={noteOf(panel.month)}
              today={today}
              wide={wide}
              onAdd={(fields) => writeThenLoad(
                () => admin.addPayment({ ...fields, teacherId: row.id, month: panel.month }),
              )}
              onRemove={(id) => writeThenLoad(() => admin.removePayment(id))}
              onClose={closePanel}
            />
          )}
        </div>
      </SlideOver>
    </AdminPage>
  );
}
