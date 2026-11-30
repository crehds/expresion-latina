/**
 * The list of all courses (odd/tasks/admin-polish S10): grouped by genre, teacher
 * or weekday into closed groups with a one-line summary, filtered by status,
 * searched, and paged inside a group. The grouping and the filter are remembered
 * in localStorage, which may be blocked: then the defaults apply.
 */
import { useState } from 'react';
import PropTypes from 'prop-types';

import {
  Button, DataTable, Disclosure, RowActions, SearchField, SegmentedControl,
} from '../../../components';
import { days } from '../../../data';
import { formatDateOnlyOrNull } from '../../../shared/dateOnly';
import { summaryCycle } from './CoursesAdminData';
import {
  COLUMN_COURSE, COLUMN_DATES, COLUMN_PRICE, COLUMN_SLOTS, EDIT_COURSE, FIELD_TEACHER, GROUP_BY,
  GROUP_OPTIONS, NO_COURSES, NO_MATCHES, NO_TEACHER, PAGE_SIZE, SEARCH_COURSES, SHOW_MORE,
  STATUS_FILTER, STATUS_OPTIONS, formatPrice, groupSummary, summarizeSlots,
} from './coursesAdminCopy';
import { courseStatus, groupCourses, matchesQuery } from './coursesListRules';

const GROUP_KEY = 'courses-admin:group';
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
  const [by, setBy] = useState(() => remembered(GROUP_KEY, GROUP_OPTIONS, 'genre'));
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
  const groups = groupCourses(visible, by, {
    genreNames, teacherNames, days, today,
  });
  const searching = query.trim() !== '';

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

  const choose = (key, setter) => (value) => {
    setter(value);
    remember(key, value);
  };

  return (
    <div className="courses-list">
      <div className="courses-list__controls">
        <SegmentedControl
          legend={GROUP_BY}
          options={GROUP_OPTIONS}
          value={by}
          onChange={choose(GROUP_KEY, setBy)}
        />
        <SegmentedControl
          legend={STATUS_FILTER}
          options={STATUS_OPTIONS}
          value={status}
          onChange={choose(STATUS_KEY, setStatus)}
        />
        <SearchField label={SEARCH_COURSES} value={query} onChange={setQuery} />
      </div>
      {courses.length === 0 && <p>{NO_COURSES}</p>}
      {courses.length > 0 && groups.length === 0 && <p role="status">{NO_MATCHES}</p>}
      {groups.map((group) => {
        const limit = shownBy[`${by}:${group.key}`] ?? PAGE_SIZE;
        return (
          <Disclosure
            key={`${by}:${group.key}`}
            open={searching}
            summary={groupSummary(
              group.label,
              group.courses.length,
              group.courses.filter(isCurrent).length,
            )}
          >
            <DataTable
              caption={group.label}
              rows={group.courses.slice(0, limit)}
              rowKey={(course) => course.id}
              columns={columns}
            />
            {group.courses.length > limit && (
              <Button
                onClick={() => setShownBy({ ...shownBy, [`${by}:${group.key}`]: limit + PAGE_SIZE })}
              >
                {SHOW_MORE}
              </Button>
            )}
          </Disclosure>
        );
      })}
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
