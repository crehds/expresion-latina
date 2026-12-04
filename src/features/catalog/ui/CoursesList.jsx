/**
 * The list of all courses (odd/tasks/admin-polish S10, S11), filtered by status and
 * searched. It opens on an overview, one tile per genre, teacher or weekday with its
 * numbers; a tile opens that group's focused view, its full table paged by 20, with a
 * strip to switch to another group and a link back. The address holds the view, the
 * grouping and the group, so the back button and a shared link work. The grouping and
 * the filter are remembered in localStorage, which may be blocked: then the defaults apply.
 */
import { useState } from 'react';
import PropTypes from 'prop-types';

import {
  Button, DataTable, FocusBar, OverviewTiles, RowActions, SearchField, SegmentedControl,
  useGroupedView,
} from '../../../components';
import { days } from '../../../data';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { summaryCycle } from './CoursesAdminData';
import {
  COLUMN_COURSE, COLUMN_DATES, COLUMN_PRICE, COLUMN_SLOTS, DAY_STEPS, EDIT_COURSE, FIELD_TEACHER,
  GROUP_BY, GROUP_NAMES, GROUP_OPTIONS, NO_COURSES, NO_MATCHES, NO_TEACHER, PAGE_SIZE,
  SEARCH_COURSES, SHOW_MORE, STATUS_FILTER, STATUS_OPTIONS, TABLE_TITLE, formatPrice,
  groupNumbers, summarizeSlots,
} from './coursesAdminCopy';
import { courseStatus, groupCourses, matchesQuery } from './coursesListRules';

const GROUP_KEY = 'courses-admin:group';
const GROUPINGS = GROUP_OPTIONS.map((option) => option.value);
const STATUS_KEY = 'courses-admin:status';

function remembered(key, options, fallback) {
  try {
    const value = window.localStorage.getItem(key);
    return options.some((option) => option.value === value) ? value : fallback;
  } catch {
    return fallback;
  }
}

function remember(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch {
    // Storage is only a convenience: the choice still holds for this visit.
  }
}

const datesText = (course) => `Del ${formatDateOnlyOrNull(course.startsOn)}${
  course.endsOn ? ` al ${formatDateOnlyOrNull(course.endsOn)}` : ''}`;

export default function CoursesList({
  courses, genres, teachers, today, onEdit,
}) {
  const {
    view, by, value, overviewTo, focusTo, chooseGrouping,
  } = useGroupedView({ storageKey: GROUP_KEY, groupings: GROUPINGS, fallback: 'genre' });
  const [status, setStatus] = useState(() => remembered(STATUS_KEY, STATUS_OPTIONS, 'all'));
  const [query, setQuery] = useState('');
  // How many rows each group shows, by group key; a group starts at one page.
  const [shownBy, setShownBy] = useState({});

  const genreNames = new Map(genres.map((g) => [g.id, g.name]));
  const teacherNames = new Map(teachers.map((t) => [t.id, t.name]));
  const cycleOf = new Map(courses.map((c) => [c.id, summaryCycle(c.cycles, today)]));
  const isCurrent = (course) => courseStatus(course.cycles, today) === 'current';

  const visible = courses.filter((course) => (status === 'all' || courseStatus(course.cycles, today) === status)
    && matchesQuery(course, {
      genreName: genreNames.get(course.genreId),
      teacherName: teacherNames.get(course.teacherId),
    }, query));
  const context = {
    genreNames, teacherNames, days, today,
  };
  const groups = groupCourses(visible, by, context);
  // The strip offers every group, so a filter or a search never moves the admin away.
  const allGroups = groupCourses(courses, by, context);
  const focused = view === 'focus' ? allGroups.find((group) => group.key === value) : undefined;
  const focusedRows = (focused && groups.find((group) => group.key === focused.key)?.courses) ?? [];
  const pageKey = focused && `${by}:${focused.key}`;
  const limit = shownBy[pageKey] ?? PAGE_SIZE;

  const columns = [
    { key: 'name', header: COLUMN_COURSE },
    {
      key: 'teacher',
      header: FIELD_TEACHER,
      render: (course) => teacherNames.get(course.teacherId) ?? NO_TEACHER,
    },
    {
      key: 'slots',
      header: COLUMN_SLOTS,
      render: (course) => summarizeSlots(cycleOf.get(course.id)?.slots ?? [], days),
    },
    { key: 'dates', header: COLUMN_DATES, render: datesText },
    {
      key: 'price',
      header: COLUMN_PRICE,
      align: 'end',
      render: (course) => formatPrice(cycleOf.get(course.id)?.monthlyPrice),
    },
    {
      key: 'actions',
      header: '',
      render: (course) => (
        <RowActions>
          <Button
            size="sm"
            aria-label={`${EDIT_COURSE} ${course.name}`}
            onClick={() => onEdit(course.id)}
          >
            {EDIT_COURSE}
          </Button>
        </RowActions>
      ),
    },
  ];

  const chooseStatus = (next) => {
    setStatus(next);
    remember(STATUS_KEY, next);
  };

  return (
    <div className="courses-list">
      {focused && (
        <FocusBar
          label={GROUP_NAMES[by]}
          back={{ label: TABLE_TITLE, to: overviewTo }}
          items={allGroups.map(({ key, label }) => ({ key, label, to: focusTo(key) }))}
          current={focused.key}
          steps={by === 'day' ? DAY_STEPS : undefined}
        />
      )}
      <div className="courses-list__controls">
        {!focused && (
          <SegmentedControl
            legend={GROUP_BY}
            options={GROUP_OPTIONS}
            value={by}
            onChange={chooseGrouping}
          />
        )}
        <SegmentedControl
          legend={STATUS_FILTER}
          options={STATUS_OPTIONS}
          value={status}
          onChange={chooseStatus}
        />
        <SearchField label={SEARCH_COURSES} value={query} onChange={setQuery} />
      </div>
      {courses.length === 0 && <p>{NO_COURSES}</p>}
      {courses.length > 0 && (focused ? focusedRows : groups).length === 0 && (
        <p role="status">{NO_MATCHES}</p>
      )}
      {!focused && groups.length > 0 && (
        <OverviewTiles
          label={GROUP_NAMES[by]}
          tiles={groups.map((group) => ({
            key: group.key,
            title: group.label,
            detail: groupNumbers(group.courses.length, group.courses.filter(isCurrent).length),
            to: focusTo(group.key),
          }))}
        />
      )}
      {focused && focusedRows.length > 0 && (
        <>
          <DataTable
            caption={focused.label}
            rows={focusedRows.slice(0, limit)}
            rowKey={(course) => course.id}
            columns={columns}
          />
          {focusedRows.length > limit && (
            <Button onClick={() => setShownBy({ ...shownBy, [pageKey]: limit + PAGE_SIZE })}>
              {SHOW_MORE}
            </Button>
          )}
        </>
      )}
    </div>
  );
}

CoursesList.propTypes = {
  courses: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string.isRequired })).isRequired,
  genres: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  teachers: PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string })).isRequired,
  today: PropTypes.string.isRequired,
  onEdit: PropTypes.func.isRequired,
};
