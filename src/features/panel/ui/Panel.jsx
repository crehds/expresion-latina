/**
 * The page the administration opens on (odd/tasks/monitoring-panel S2): what waits, when the room
 * is free, and the chosen month's money and indicators. The month is the previous or current one.
 */
import { useState } from 'react';

import AdminPage from '../../../components/AdminPage/AdminPage';
import SegmentedControl from '../../../components/SegmentedControl/SegmentedControl';
import { todayInLima } from '../../../shared/limaCalendar';
import useWide from '../../rentals/ui/useWide';
import { monthRange, monthsOffered } from '../../teacherPayments/domain/teacherMonth';
import { usePanelServices } from '../composition/usePanel';
import { AcademyBlock, RentalsBlock } from './MoneyBlocks';
import { AbsentBlock, CourseAttendanceBlock, SingleClassesBlock } from './IndicatorBlocks';
import PendingBlock from './PendingBlock';
import SalonBlock from './SalonBlock';
import * as copy from './panelCopy';

// The month's tray and the avatar are the ones of the payments to teachers.
import '../../teacherPayments/ui/css/teacher-payments.css';
import './css/panel.css';

export default function Panel() {
  const services = usePanelServices();
  const wide = useWide();
  const today = todayInLima(new Date());
  const offered = monthsOffered(today);
  const [chosen, setMonth] = useState(null);
  const month = chosen ?? offered[1];

  if (!services) return null;

  const { from, to } = monthRange(month);
  return (
    <AdminPage title={copy.TITLE} description={copy.todayLine(today)}>
      <div className="panel">
        <div className="panel__now">
          <PendingBlock services={services} wide={wide} />
          <SalonBlock services={services} today={today} wide={wide} />
        </div>
        <div className="teacher-payments__top panel__month">
          <h2 className="panel__month-title">{copy.MONTH}</h2>
          <div className="teacher-payments__months">
            <SegmentedControl
              legend={copy.MONTHS_LEGEND}
              options={offered.map((value) => ({ value, label: copy.monthOption(value) }))}
              value={month}
              onChange={setMonth}
            />
          </div>
          <p className="panel__muted">
            {month === offered[1] ? copy.upToToday(today) : copy.wholeMonth(from, to)}
          </p>
        </div>
        <div className="panel__grid">
          <AcademyBlock services={services} month={month} />
          <RentalsBlock services={services} month={month} today={today} />
          <CourseAttendanceBlock services={services} month={month} />
          <div className="panel__column">
            <AbsentBlock services={services} month={month} />
            <SingleClassesBlock services={services} month={month} wide={wide} />
          </div>
        </div>
      </div>
    </AdminPage>
  );
}
