import { Component } from 'react';

import { Page } from '../../components';
import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import AttendanceProvider from '../../features/attendance/composition/AttendanceProvider';
import AttendanceLegend from '../../features/attendance/ui/AttendanceLegend';
import AttendanceReadError from '../../features/attendance/ui/AttendanceReadError';
import SessionAttendance from '../../features/attendance/ui/SessionAttendance';
import { addDays, todayInLima, weekdayOf } from '../../shared/limaCalendar';
import { teacherProfileLink } from '../Teachers/components/TeacherProfileOverlay';
import DayAgenda from './components/DayAgenda';
import DayPicker from './components/DayPicker';
import SignUpNotice from './components/SignUpNotice';
import UpcomingSingleClasses, { UpcomingNotice } from './components/UpcomingSingleClasses';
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

/** The academy's single classes of that same date, earliest first. */
function singleClassesForWeekday(singleClasses, weekday) {
  return blocksForWeekday(singleClasses, weekday).sort((a, b) => a.start.localeCompare(b.start));
}

/** The single classes after the week shown, earliest first (upcoming-single-classes S3). */
function singleClassesAfterWeek(singleClasses) {
  const lastDay = addDays(todayInLima(new Date()), 6);
  return singleClasses.filter((offer) => offer.date > lastDay)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
}

/** Today when the academy teaches today, otherwise the first day it does. */
function initialWeekday(days) {
  const today = new Date().getDay();
  if (days.some((day) => day.weekday === today)) return today;
  return days[0]?.weekday ?? today;
}

// Where a teacher's name goes: the teacher's own page.
const teacherLink = teacherProfileLink('/schedules');

class ScheduleView extends Component {
  constructor(props, context) {
    super(props, context);

    // Every day of the week shows, an empty one saying so (owner, L33). A day holding only a rented
    // space or a single class still holds something.
    const active = new Set(context.getActiveDays().map((day) => day.id));
    const singleClasses = context.singleClasses ?? [];
    this.days = context.days;
    this.daysWithSomething = context.days.filter((day) => active.has(day.id)
      || blocksForWeekday(context.rentalBlocks, day.weekday).length > 0
      || blocksForWeekday(singleClasses, day.weekday).length > 0);
    this.mediaQuery = window.matchMedia(WIDE_SCREEN);

    this.state = {
      selectedWeekday: initialWeekday(this.daysWithSomething),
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

  // What goes under each class: the attendance control of a signed-in member. It
  // renders nothing for anyone else, so the card is what it was without it.
  renderSessionAction = (session) => {
    const { whatsappLink } = this.context;
    return <SessionAttendance session={session} whatsappLink={whatsappLink} />;
  };

  render() {
    const { selectedWeekday, isWide } = this.state;
    const currentWeekday = new Date().getDay();
    const {
      getSessionsForWeekday, rentalBlocks, getTeacherById, getGenreById, singleClasses = [],
      whatsappLink,
    } = this.context;
    const getBlocksForWeekday = (weekday) => blocksForWeekday(rentalBlocks, weekday);
    const getSingleClassesForWeekday = (weekday) => (
      singleClassesForWeekday(singleClasses, weekday)
    );
    const singleClassNames = (single) => ({
      teacherName: getTeacherById(single.teacherId)?.name,
      genreName: getGenreById(single.genreId)?.name,
    });
    const upcoming = singleClassesAfterWeek(singleClasses);
    const upcomingList = (
      <UpcomingSingleClasses offers={upcoming} singleClassNames={singleClassNames} />
    );

    // Nothing to show only when no day holds a class, a rented space or a single class (L29).
    if (this.daysWithSomething.length === 0) {
      return (
        <Page title="Horarios" className="schedules">
          <p className="text-md schedules__empty">
            Todavía no publicamos el horario de esta semana.
          </p>
          {upcomingList}
        </Page>
      );
    }

    // Only one layout is rendered. Shipping both and hiding one with CSS would
    // put the entire week in the DOM of every phone.
    if (isWide) {
      return (
        <Page title="Horarios" lead="Las clases de la semana, día por día." className="schedules">
          <UpcomingNotice offers={upcoming} />
          <SignUpNotice whatsappLink={whatsappLink} />
          <AttendanceReadError />
          <AttendanceLegend />
          <WeekColumns
            days={this.days}
            sessionsByWeekday={getSessionsForWeekday}
            rentalBlocksByWeekday={getBlocksForWeekday}
            singleClassesByWeekday={getSingleClassesForWeekday}
            singleClassNames={singleClassNames}
            currentWeekday={currentWeekday}
            renderSessionAction={this.renderSessionAction}
            teacherLink={teacherLink}
          />
          {upcomingList}
        </Page>
      );
    }

    const selectedDay = this.days.find((day) => day.weekday === selectedWeekday);

    return (
      <Page title="Horarios" lead="Elige un día para ver sus clases." className="schedules">
        <UpcomingNotice offers={upcoming} />
        <SignUpNotice whatsappLink={whatsappLink} />
        <AttendanceReadError />
        <AttendanceLegend />
        <DayPicker
          days={this.days}
          selectedWeekday={selectedWeekday}
          currentWeekday={currentWeekday}
          onSelect={this.handleSelectDay}
        />
        {selectedDay && (
          <>
            <h2 className="schedules__day">{selectedDay.name}</h2>
            <DayAgenda
              day={selectedDay}
              sessions={getSessionsForWeekday(selectedWeekday)}
              rentalBlocks={getBlocksForWeekday(selectedWeekday)}
              singleClasses={getSingleClassesForWeekday(selectedWeekday)}
              singleClassNames={singleClassNames}
              renderSessionAction={this.renderSessionAction}
              teacherLink={teacherLink}
            />
          </>
        )}
        {upcomingList}
      </Page>
    );
  }
}

ScheduleView.contextType = ContentContext;

// The provider sits here, and not in App.jsx, so that it exists only on this page.
// It is inert for anyone without a signed-in member and never starts the session.

function Schedules() {
  return (
    <AttendanceProvider>
      <ScheduleView />
    </AttendanceProvider>
  );
}

export default Schedules;
