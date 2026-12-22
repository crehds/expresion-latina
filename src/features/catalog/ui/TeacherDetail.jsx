/**
 * One teacher's page (S15, S9): a summary card and, beside it, two cards apart: the
 * profile (genres included) saved from its own footer, and the account link with its
 * own actions (odd/tasks/admin-polish S8). Delete follows the list's rule: a teacher a
 * course uses is refused. Every save reads the catalog again, so the card shows what
 * the database holds.
 */
import PropTypes from 'prop-types';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';

import {
  AdminPage, Button, Card, useAdminBar,
} from '../../../components';
import useBack from '../../../shared/navigation/useBack';
import TeacherAccountLink from './TeacherAccountLink';
import TeacherDetailCard from './TeacherDetailCard';
import TeacherDetailForm from './TeacherDetailForm';
import useTeachersAdminData from './TeachersAdminData';
import {
  ACCOUNT_SECTION, BACK, DELETE_TEACHER, IN_USE, LOADING, LOAD_ERROR, NOT_FOUND, RETRY, TITLE,
  saveErrorMessage,
} from './teachersAdminCopy';

import './css/teachers-admin.css';
import './css/teacher-detail.css';

const byPosition = (a, b) => a.position - b.position;
const useTeacherBack = () => useBack({ to: '/admin/teachers', label: BACK });

// On a phone the way back leads the frame's top bar (AdminPage's `back`), not the actions.
function BackLink() {
  const { to, label } = useTeacherBack();
  if (useAdminBar()) return null;
  return <Link className="button button--secondary button--md" to={to}>{label}</Link>;
}
const backLink = <BackLink />;

export default function TeacherDetail({ teacherId }) {
  const {
    admin, catalogReader, state, reload, retry,
  } = useTeachersAdminData();
  const navigate = useNavigate();
  const back = useTeacherBack();
  const [notice, setNotice] = useState('');

  if (!admin || !catalogReader) {
    return null;
  }
  if (state.phase !== 'ready') {
    return (
      <AdminPage title={TITLE} back={back} actions={backLink}>
        {state.phase === 'loading' ? <p className="text-md" role="status">{LOADING}</p> : (
          <div>
            <p className="text-md teachers-admin__alert" role="alert">{LOAD_ERROR}</p>
            <Button onClick={retry}>{RETRY}</Button>
          </div>
        )}
      </AdminPage>
    );
  }

  const { catalog, links } = state;
  const teacher = catalog.teachers.find((row) => row.id === teacherId);
  if (!teacher) {
    return (
      <AdminPage title={TITLE} back={back} actions={backLink}>
        <p className="text-md" role="alert">{NOT_FOUND}</p>
      </AdminPage>
    );
  }

  const genres = [...catalog.genres].sort(byPosition);
  const genreIds = catalog.teacherGenres
    .filter((row) => row.teacher_id === teacher.id)
    .sort(byPosition)
    .map((row) => row.genre_id);
  const genreNames = genreIds
    .map((id) => genres.find((genre) => genre.id === id)?.name)
    .filter(Boolean);

  const handleSave = async (input, ids) => {
    const written = await admin.updateProfile({
      ...input, id: teacher.id, photoPath: teacher.photo_path,
    });
    if (!written.ok) {
      return written;
    }
    const replaced = await admin.replaceGenres(teacher.id, ids);
    await reload();
    return replaced;
  };

  const handleDelete = async () => {
    setNotice('');
    if (catalog.courses.some((course) => course.teacher_id === teacher.id)) {
      setNotice(IN_USE);
      return;
    }
    // eslint-disable-next-line no-alert -- one irreversible delete, one native confirmation
    if (!window.confirm(`¿Eliminar a ${teacher.name}?`)) {
      return;
    }
    const result = await admin.remove(teacher.id);
    if (result.ok) {
      navigate('/admin/teachers');
    } else {
      setNotice(saveErrorMessage(result.code));
    }
  };

  return (
    <AdminPage
      title={teacher.name}
      back={back}
      actions={(
        <>
          {backLink}
          <Button variant="danger" onClick={handleDelete}>{DELETE_TEACHER}</Button>
        </>
      )}
    >
      {notice && <p className="text-md teachers-admin__alert" role="alert">{notice}</p>}
      <div className="teacher-detail">
        <TeacherDetailCard
          teacher={teacher}
          genreNames={genreNames}
          courseCount={catalog.courses.filter((course) => course.teacher_id === teacher.id).length}
          linked={links.some((link) => link.teacherId === teacher.id)}
        />
        <div className="teacher-detail__main">
          <TeacherDetailForm
            // A new form for each teacher, so no value of the previous one stays.
            key={teacher.id}
            teacher={teacher}
            teachers={catalog.teachers}
            genres={genres}
            genreIds={genreIds}
            onSave={handleSave}
          />
          <Card title={ACCOUNT_SECTION}>
            <TeacherAccountLink teacherId={teacher.id} links={links} onChanged={reload} />
          </Card>
        </div>
      </div>
    </AdminPage>
  );
}

TeacherDetail.propTypes = { teacherId: PropTypes.string.isRequired };
