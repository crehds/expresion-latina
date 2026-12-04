import { Page } from '../../components';
import { useContent } from '../../features/catalog/composition/ContentProvider';
import { TeachersGrid } from './components';

/**
 * The faculty: who teaches this month. Each teacher is a link to their own page
 * (/teachers/:teacherId, see TeacherPage), so a teacher can be shared with a friend and
 * a class in the schedule can point at the person teaching it.
 */
function Teachers() {
  const { getActiveTeacherIds, teachers } = useContent();

  return (
    /*
     * The lead carries "this month" because the list has no heading of its own
     * saying so: with the past teachers gone there is one list, and a section
     * title above it would repeat the page title.
     */
    <Page
      title="Profesores"
      lead="Quienes dictan este mes. Toca a un profesor para ver su perfil."
    >
      <TeachersGrid teachers={teachers} activeIds={getActiveTeacherIds()} />
    </Page>
  );
}

export default Teachers;
