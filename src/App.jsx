import { Suspense, lazy } from 'react';
import { Navigate, Routes, Route } from 'react-router-dom';

import Loader from './components/Loader/Loader';
import AdminRoute from './composition/AdminRoute';
import BackendRoute from './composition/BackendRoute';
import PublicLayout from './composition/PublicLayout';
import ConsentGate from './features/accounts/ui/ConsentGate';
import ContentGate from './features/catalog/ui/ContentGate';

import './styles/reset.css';
import './styles/brand.css';
import './styles/colors.css';
import './styles/typography.css';
import './styles/utils.css';
import './App.css';

const Home = lazy(() => import('./pages/Home/Home'));
const Teachers = lazy(() => import('./pages/Teachers/Teachers'));
const TeacherPage = lazy(() => import('./pages/Teachers/TeacherPage'));
const DanceGenres = lazy(() => import('./pages/DanceGenres/DanceGenres'));
const Schedules = lazy(() => import('./pages/Schedules/Schedules'));
const Contact = lazy(() => import('./pages/Contact/Contact'));
const Login = lazy(() => import('./pages/Login/Login'));
const AuthCallback = lazy(() => import('./pages/AuthCallback/AuthCallback'));
const AuthConfirm = lazy(() => import('./pages/AuthConfirm/AuthConfirm'));
const Account = lazy(() => import('./pages/Account/Account'));
const MyClasses = lazy(() => import('./pages/MyClasses/MyClasses'));
const Privacy = lazy(() => import('./pages/Privacy/Privacy'));
const Terms = lazy(() => import('./pages/Terms/Terms'));
const SingleClass = lazy(() => import('./pages/SingleClass/SingleClass'));
const AdminFrame = lazy(() => import('./pages/Admin/AdminFrame'));
const AdminAttendance = lazy(() => import('./pages/Admin/AdminAttendance'));
const AdminAttendanceClass = lazy(() => import('./pages/Admin/AdminAttendanceClass'));
const AdminCourses = lazy(() => import('./pages/Admin/AdminCourses'));
const AdminTeachers = lazy(() => import('./pages/Admin/AdminTeachers'));
const AdminCourseDetail = lazy(() => import('./pages/Admin/AdminCourseDetail'));
const AdminTeacherDetail = lazy(() => import('./pages/Admin/AdminTeacherDetail'));
const AdminRentals = lazy(() => import('./pages/Admin/AdminRentals'));
const AdminRentalsCalendar = lazy(() => import('./pages/Admin/AdminRentalsCalendar'));
const AdminRentalsList = lazy(() => import('./pages/Admin/AdminRentalsList'));
const AdminRentalsRates = lazy(() => import('./pages/Admin/AdminRentalsRates'));
const AdminRenters = lazy(() => import('./pages/Admin/AdminRenters'));
const AdminTeacherPayments = lazy(() => import('./pages/Admin/AdminTeacherPayments'));
const AdminGenres = lazy(() => import('./pages/Admin/AdminGenres'));
const AdminHolidays = lazy(() => import('./pages/Admin/AdminHolidays'));
const AdminNews = lazy(() => import('./pages/Admin/AdminNews'));
const AdminPanel = lazy(() => import('./pages/Admin/AdminPanel'));
const AdminVideos = lazy(() => import('./pages/Admin/AdminVideos'));
const AdminReviews = lazy(() => import('./pages/Admin/AdminReviews'));
const AdminStudio = lazy(() => import('./pages/Admin/AdminStudio'));
const AdminPeople = lazy(() => import('./pages/Admin/AdminPeople'));
const AdminPersonDetail = lazy(() => import('./pages/Admin/AdminPersonDetail'));
const AdminSubscriptions = lazy(() => import('./pages/Admin/AdminSubscriptions'));
const AdminPackages = lazy(() => import('./pages/Admin/AdminPackages'));
const AdminSingleClasses = lazy(() => import('./pages/Admin/AdminSingleClasses'));
const AdminSingleClassDetail = lazy(() => import('./pages/Admin/AdminSingleClassDetail'));
const AdminPeopleMerge = lazy(() => import('./pages/Admin/AdminPeopleMerge'));
const Enroll = lazy(() => import('./pages/Enroll/Enroll'));
const NotFound = lazy(() => import('./pages/NotFound/NotFound'));

export default function App() {
  return (
    <div className="App">
      <PublicLayout>
        <Suspense fallback={<Loader loaderName="grid" />}>
          <ConsentGate>
            <Routes>
              <Route index element={<ContentGate><Home /></ContentGate>} />
              <Route path="/teachers" element={<ContentGate><Teachers /></ContentGate>} />
              <Route
                path="/teachers/:teacherId"
                element={<ContentGate><TeacherPage /></ContentGate>}
              />
              <Route path="/dances/*" element={<ContentGate><DanceGenres /></ContentGate>} />
              <Route path="/schedules" element={<ContentGate><Schedules /></ContentGate>} />
              <Route path="/contact" element={<ContentGate><Contact /></ContentGate>} />
              {/* The account pages exist only while the backend is on. */}
              <Route path="/login" element={<BackendRoute><Login /></BackendRoute>} />
              <Route
                path="/auth/callback"
                element={<BackendRoute><AuthCallback /></BackendRoute>}
              />
              {/* The link of a confirmation or recovery email; it verifies on a button press. */}
              <Route
                path="/auth/confirm"
                element={<BackendRoute><AuthConfirm /></BackendRoute>}
              />
              <Route path="/account" element={<BackendRoute><Account /></BackendRoute>} />
              <Route path="/my-classes" element={<BackendRoute><MyClasses /></BackendRoute>} />
              <Route path="/enroll" element={<BackendRoute><Enroll /></BackendRoute>} />
              {/* A single class takes sign-ups without an account, so it needs the backend. */}
              <Route
                path="/single-classes/:classId"
                element={<BackendRoute><ContentGate><SingleClass /></ContentGate></BackendRoute>}
              />
              {/*
              * The notice is static and the consent gate lets it through, so a
              * member whose consent is pending can read what they are asked to
              * accept.
              */}
              <Route path="/privacy" element={<BackendRoute><Privacy /></BackendRoute>} />
              <Route path="/terms" element={<BackendRoute><Terms /></BackendRoute>} />
              {/*
              * The admin pages: behind the kill switch like the account pages and
              * then behind the admin check, which mounts nothing for anyone else.
              * They share one frame (the heading of the area and the
              * sub-navigation), so a new admin page is one more route here and one
              * more entry in the frame. The layout route has no path of its own;
              * /admin itself is the panel.
              */}
              <Route
                element={<BackendRoute><AdminRoute><AdminFrame /></AdminRoute></BackendRoute>}
              >
                <Route path="/admin" element={<AdminPanel />} />
                <Route path="/admin/people" element={<AdminPeople />} />
                <Route path="/admin/people/:personId" element={<AdminPersonDetail />} />
                <Route path="/admin/people/:personId/merge" element={<AdminPeopleMerge />} />
                <Route path="/admin/subscriptions" element={<AdminSubscriptions />} />
                <Route path="/admin/packages" element={<AdminPackages />} />
                <Route path="/admin/single-classes" element={<AdminSingleClasses />} />
                <Route path="/admin/single-classes/:classId" element={<AdminSingleClassDetail />} />
                {/* The member pages retired into the person file; old bookmarks go to Personas. */}
                <Route path="/admin/members/*" element={<Navigate to="/admin/people" replace />} />
                <Route
                  path="/admin/attendance"
                  element={<ContentGate><AdminAttendance /></ContentGate>}
                />
                <Route
                  path="/admin/attendance/class/:courseId/:date/:startsAt"
                  element={<AdminAttendanceClass />}
                />
                <Route path="/admin/courses" element={<AdminCourses />} />
                <Route path="/admin/courses/:courseId" element={<AdminCourseDetail />} />
                {/* The rentals pages share one workspace: their data, read once, and panels. */}
                <Route path="/admin/rentals" element={<AdminRentals />}>
                  <Route index element={<AdminRentalsCalendar />} />
                  <Route path="list" element={<AdminRentalsList />} />
                  <Route path="rates" element={<AdminRentalsRates />} />
                </Route>
                <Route path="/admin/renters" element={<AdminRenters />} />
                <Route path="/admin/teachers" element={<AdminTeachers />} />
                <Route path="/admin/teachers/:teacherId" element={<AdminTeacherDetail />} />
                <Route path="/admin/teacher-payments" element={<AdminTeacherPayments />} />
                <Route path="/admin/genres" element={<AdminGenres />} />
                <Route path="/admin/holidays" element={<AdminHolidays />} />
                <Route path="/admin/news" element={<AdminNews />} />
                <Route path="/admin/videos" element={<AdminVideos />} />
                <Route path="/admin/reviews" element={<AdminReviews />} />
                <Route path="/admin/studio" element={<AdminStudio />} />
              </Route>
              {/*
              * Last, and matching whatever the ones above did not. Without it an
              * address nobody recognises rendered the nav and the footer with
              * nothing between them, which reads as a broken site rather than a
              * wrong turn.
              */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </ConsentGate>
        </Suspense>
      </PublicLayout>
    </div>
  );
}
