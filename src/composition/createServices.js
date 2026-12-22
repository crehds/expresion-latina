/**
 * Composition root of the backend services (Design: D10).
 *
 * `src/shared/**` may not import from `src/features/**`, so the shared
 * `BackendProvider` receives this function as a prop instead of knowing the
 * adapters. It gets the lazy client getter and returns the adapters; none of
 * them loads supabase-js until a method runs. What an adapter needs besides the
 * client, such as the reader of the backend's public Auth settings or of the
 * public catalog rows, is wired in here too, so the adapters stay free of the build configuration.
 */
import { createAuthAdapter } from '../features/accounts/adapters/authAdapter';
import { createAttendanceAdapter } from '../features/attendance/adapters/attendanceAdapter';
import { createCatalogAdapter } from '../features/catalog/adapters/catalogAdapter';
import { createCourseAttendanceAdapter } from '../features/courseAttendance/adapters/courseAttendanceAdapter';
import { createCoursesAdminAdapter } from '../features/catalog/adapters/coursesAdminAdapter';
import { createGenresAdminAdapter } from '../features/catalog/adapters/genresAdminAdapter';
import { createHolidaysAdminAdapter } from '../features/catalog/adapters/holidaysAdminAdapter';
import { createTeachersAdminAdapter } from '../features/catalog/adapters/teachersAdminAdapter';
import { createRentalsAdminAdapter } from '../features/rentals/adapters/rentalsAdminAdapter';
import { createMembershipAdapter } from '../features/membership/adapters/membershipAdapter';
import { createPeopleAdminAdapter } from '../features/people/adapters/peopleAdminAdapter';
import { createMyPersonAdapter } from '../features/people/adapters/myPersonAdapter';
import { createMySubscriptionsAdapter } from '../features/subscriptions/adapters/mySubscriptionsAdapter';
import { createSubscriptionsAdminAdapter } from '../features/subscriptions/adapters/subscriptionsAdminAdapter';
import { createMySingleClassesAdapter } from '../features/singleClasses/adapters/mySingleClassesAdapter';
import { createSingleClassSignUpAdapter } from '../features/singleClasses/adapters/singleClassSignUpAdapter';
import { createSingleClassesAdminAdapter } from '../features/singleClasses/adapters/singleClassesAdminAdapter';
import { createNewsAdapter } from '../features/news/adapters/newsAdapter';
import { createNewsAdminAdapter } from '../features/news/adapters/newsAdminAdapter';
import createPanelAdapter from '../features/panel/adapters/panelAdapter';
import { createSiteContentAdminAdapter } from '../features/siteContent/adapters/siteContentAdminAdapter';
import { createTeacherPaymentsAdapter } from '../features/teacherPayments/adapters/teacherPaymentsAdapter';
import { fetchAuthSettings, fetchPublicRows, publicStorageUrl } from '../shared/backend/client';

export default function createServices(getClient) {
  return {
    auth: createAuthAdapter(getClient, { fetchSettings: fetchAuthSettings }),
    membership: createMembershipAdapter(getClient),
    attendance: createAttendanceAdapter(getClient),
    catalog: createCatalogAdapter(fetchPublicRows),
    genresAdmin: createGenresAdminAdapter(getClient),
    holidaysAdmin: createHolidaysAdminAdapter(getClient),
    teachersAdmin: createTeachersAdminAdapter(getClient),
    coursesAdmin: createCoursesAdminAdapter(getClient),
    rentalsAdmin: createRentalsAdminAdapter(getClient),
    peopleAdmin: createPeopleAdminAdapter(getClient),
    myPerson: createMyPersonAdapter(getClient),
    mySubscriptions: createMySubscriptionsAdapter(getClient),
    subscriptionsAdmin: createSubscriptionsAdminAdapter(getClient),
    courseAttendance: createCourseAttendanceAdapter(getClient),
    singleClassesAdmin: createSingleClassesAdminAdapter(getClient),
    singleClassSignUp: createSingleClassSignUpAdapter(getClient),
    mySingleClasses: createMySingleClassesAdapter(getClient),
    siteContentAdmin: createSiteContentAdminAdapter(getClient),
    news: createNewsAdapter(fetchPublicRows, publicStorageUrl),
    newsAdmin: createNewsAdminAdapter(getClient, publicStorageUrl),
    teacherPaymentsAdmin: createTeacherPaymentsAdapter(getClient),
    panelAdmin: createPanelAdapter(getClient),
  };
}
