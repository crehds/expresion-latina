import { Component } from 'react';
import PropTypes from 'prop-types';

import { Page } from '../../components';
import { ContentContext } from '../../features/catalog/composition/ContentProvider';
import withRouter from '../../hocs/withRouter';
import { TeacherPanel, TeachersGrid } from './components';

/**
 * The faculty, and one teacher's profile.
 *
 * Which profile is open lives in the URL rather than in state: /teachers/omar
 * is a page that can be linked to, so a class in the schedule can point at the
 * person teaching it, and a visitor can share a teacher with a friend.
 *
 * One grid at every width. A phone used to get its own component that paged
 * the faculty four at a time behind two arrows pinned to the middle of the
 * viewport, and padded its two-card slide by 30rem on a 36rem screen. A grid
 * that reflows needs none of that: the phone scrolls, which is the gesture it
 * already has, and the same markup groups who is teaching now on every screen
 * rather than only on a desktop.
 */
// eslint-disable-next-line react/prefer-stateless-function
class Teachers extends Component {
  showProfile = (teacher) => {
    const { navigate } = this.props;

    return navigate(teacher ? `/teachers/${teacher.id}` : '/teachers');
  };

  render() {
    const { params } = this.props;
    const { getActiveTeacherIds, getTeacherById, teachers } = this.context;

    // An unknown id in the URL shows the faculty rather than an empty modal,
    // which is what a stale link from an old schedule produces.
    const teacherForModal = params.teacherId ? getTeacherById(params.teacherId) : null;

    return (
      /*
       * The lead carries "this month" because the list no longer has a
       * heading of its own saying so: with the past teachers gone there is
       * one list, and a section title above it would repeat the page title.
       */
      <Page
        title="Profesores"
        lead="Quienes dictan este mes. Toca a un profesor para ver su perfil."
      >
        <TeachersGrid
          teachers={teachers}
          activeIds={getActiveTeacherIds()}
          showProfile={this.showProfile}
        />

        {teacherForModal && (
          <TeacherPanel
            onClose={() => this.showProfile()}
            teacher={teacherForModal}
          />
        )}
      </Page>
    );
  }
}

Teachers.contextType = ContentContext;

Teachers.propTypes = {
  navigate: PropTypes.func.isRequired,
  params: PropTypes.shape({ teacherId: PropTypes.string }).isRequired,
};

export default withRouter(Teachers);
