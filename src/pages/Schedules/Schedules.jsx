import { Component } from 'react';

import { Page } from '../../components';
import { whatsappLink } from '../../data';
import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import AttendanceProvider from '../../features/attendance/composition/AttendanceProvider';
import AttendanceLegend from '../../features/attendance/ui/AttendanceLegend';
import AttendanceReadError from '../../features/attendance/ui/AttendanceReadError';
import MembershipRequiredModal from '../../features/attendance/ui/MembershipRequiredModal';
import SessionAttendance from '../../features/attendance/ui/SessionAttendance';
import { addDays, todayInLima, weekdayOf } from '../../shared/limaCalendar';
import TeacherProfileOverlay, { teacherProfileLink } from '../Teachers/components/TeacherProfileOverlay';
import DayAgenda from './components/DayAgenda';
import DayPicker from './components/DayPicker';
import WeekColumns from './components/WeekColumns';

import './css/schedules.css';

const WIDE_SCREEN = '(min-width: 768px)';

/**
 * The rented spaces of the date a weekday falls on in the week shown (today to
 * today + 6), the date its classes come from too.
 */
function blocksForWeekday(rentalBlocks, weekday) {
  const today = todayInLima(new Date());
  const date = addDays(today, (weekday - weekdayOf(today) + 7) % 7);
  return rentalBlocks.filter((block) => block.date === date);
}

/** Today when the academy teaches today, otherwise the first day it does. */
function initialWeekday(days) {
  const today = new Date().getDay();
  if (days.some((day) => day.weekday === today)) return today;
  return days[0]?.weekday ?? today;
}

// What goes under each class: the attendance control of a signed-in member. It
// renders nothing for anyone else, so the card is what it was without it.
const renderSessionAction = (session) => (
  <SessionAttendance session={session} whatsappLink={whatsappLink} />
);

// Where a teacher's name goes: back to this page with that teacher in the address,
// which opens the profile over the schedule (see Schedules below).
const teacherLink = teacherProfileLink('/schedules');

class ScheduleView extends Component {
  constructor(props, context) {
    super(props, context);

    // A day holding only a rented space is still a day of the schedule.
    const active = new Set(context.getActiveDays().map((day) => day.id));
    this.days = context.days.filter((day) => active.has(day.id)
      || blocksForWeekday(context.rentalBlocks, day.weekday).length > 0);
    this.mediaQuery = window.matchMedia(WIDE_SCREEN);

    this.state = {
      selectedWeekday: initialWeekday(this.days),
      // Read before the first paint, so the right layout renders straight away
      // instead of flashing the other one.
      isWide: this.mediaQuery.matches,
    };
  }

  componentDidMount() {
    this.mediaQuery.addEventListener('change', this.handleViewportChange);
  }

  componentWillUnmount() {
    this.mediaQuery.removeEventListener('change', this.handleViewportChange);
  }

  handleViewportChange = (event) => this.setState({ isWide: event.matches });

  handleSelectDay = (selectedWeekday) => this.setState({ selectedWeekday });

  render() {
    const { selectedWeekday, isWide } = this.state;
    const currentWeekday = new Date().getDay();
    const { getSessionsForWeekday, hasPublishedSchedule, rentalBlocks } = this.context;
    const getBlocksForWeekday = (weekday) => blocksForWeekday(rentalBlocks, weekday);

    if (!hasPublishedSchedule()) {
      return (
        <Page title="Horarios" className="schedules">
          <p className="text-md schedules__empty">
            Todavía no publicamos el horario de esta semana.
          </p>
        </Page>
      );
    }

    // Only one layout is rendered. Shipping both and hiding one with CSS would
    // put the entire week in the DOM of every phone.
    if (isWide) {
      return (
        <Page title="Horarios" lead="Las clases de la semana, día por día." className="schedules">
          <AttendanceReadError />
          <AttendanceLegend />
          <WeekColumns
            days={this.days}
            sessionsByWeekday={getSessionsForWeekday}
            rentalBlocksByWeekday={getBlocksForWeekday}
            currentWeekday={currentWeekday}
            renderSessionAction={renderSessionAction}
            teacherLink={teacherLink}
          />
        </Page>
      );
    }

    const selectedDay = this.days.find((day) => day.weekday === selectedWeekday);

    return (
      <Page title="Horarios" lead="Elige un día para ver sus clases." className="schedules">
        <AttendanceReadError />
        <AttendanceLegend />
        <DayPicker
          days={this.days}
          selectedWeekday={selectedWeekday}
          onSelect={this.handleSelectDay}
        />
        {selectedDay && (
          <DayAgenda
            day={selectedDay}
            sessions={getSessionsForWeekday(selectedWeekday)}
            rentalBlocks={getBlocksForWeekday(selectedWeekday)}
            renderSessionAction={renderSessionAction}
            teacherLink={teacherLink}
          />
        )}
      </Page>
    );
  }
}

ScheduleView.contextType = ContentContext;

// The provider sits here, and not in App.jsx, so that it exists only on this page.
// It is inert for anyone without a signed-in member and never starts the session.
//
// The profile of a teacher opens over the schedule (see TeacherProfileOverlay). It is a
// sibling of the schedule, not a wrapper around it, so ScheduleView keeps its place in
// the tree when the search changes and the chosen day stays put.
function Schedules() {
  return (
    <AttendanceProvider>
      <ScheduleView />
      <TeacherProfileOverlay />
      <MembershipRequiredModal whatsappLink={whatsappLink} />
    </AttendanceProvider>
  );
}

export default Schedules;
