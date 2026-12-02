import { PureComponent } from 'react';
import PropTypes from 'prop-types';

import withRouter from '../../../../../hocs/withRouter';
import withSession from '../../../../../features/accounts/composition/withSession';
import useIsTeacher
  from '../../../../../features/courseAttendance/ui/teacher/useIsTeacher';
import Option from './Option';

import '../css/options.css';

const MY_CLASSES = { id: 'my-classes', name: 'Mis clases', path: '/my-classes' };

const OPTIONS = [{
  id: 1,
  name: 'Inicio',
  path: '/',
},
{
  id: 2,
  name: 'Profesores',
  path: '/teachers',
},
{
  id: 3,
  name: 'Clases',
  path: '/dances',
},
{
  id: 4,
  name: 'Horario',
  path: '/schedules',
},
{
  id: 5,
  name: 'Encuéntranos',
  path: '/contact',
},
];

// The entries the session adds after the five public ones. While the backend is
// off (status "disabled") and while a session loads there are none: a visitor
// must not be offered a sign-in that is about to turn into an account link. A
// stored session starts as "loading", so "idle" only means that nothing is
// stored or loaded, and a visitor can sign in.
function sessionOptions({ status, profile }) {
  if (status === 'signed-in') {
    const words = (profile?.fullName ?? '').split(/\s+/).filter(Boolean).slice(0, 2);
    const initials = words.map((word) => word[0].toUpperCase()).join('');
    const account = {
      id: 'account', name: 'Mi cuenta', path: '/account', variant: 'account', initials,
    };
    // One entry for the whole admin area: it links to the members and stays lit
    // on every other admin page.
    return profile?.isAdmin
      ? [{
        id: 'admin', name: 'Admin', path: '/admin/people', activePath: '/admin', variant: 'admin',
      }, account]
      : [account];
  }
  if (status === 'idle' || status === 'signed-out' || status === 'error') {
    return [{
      id: 'login', name: 'Ingresar', path: '/login', variant: 'login',
    }];
  }
  return [];
}

class Options extends PureComponent {
  render() {
    const {
      isTeacher, location, onNavigate, session,
    } = this.props;
    return (
      <ul className="options">
        {
          [
            ...OPTIONS, ...(isTeacher ? [MY_CLASSES] : []), ...sessionOptions(session),
          ].map((option) => (
            <Option
              key={option.id}
              activePath={option.activePath}
              location={location}
              name={option.name}
              variant={option.variant}
              initials={option.initials}
              onNavigate={onNavigate}
              path={option.path}
            />
          ))
        }
      </ul>
    );
  }
}

Options.propTypes = {
  isTeacher: PropTypes.bool,
  location: PropTypes.instanceOf(Object).isRequired,
  onNavigate: PropTypes.func.isRequired,
  session: PropTypes.shape({
    status: PropTypes.string.isRequired,
    profile: PropTypes.shape({ isAdmin: PropTypes.bool, fullName: PropTypes.string }),
  }).isRequired,
};

Options.defaultProps = { isTeacher: false };

// The session is read outside the class (no hooks inside it); the router props
// reach it through withRouter.
function OptionsWithTeacher({ location, onNavigate, session }) {
  const isTeacher = useIsTeacher(session) === true;
  return (
    <Options isTeacher={isTeacher} location={location} onNavigate={onNavigate} session={session} />
  );
}

OptionsWithTeacher.propTypes = {
  location: PropTypes.instanceOf(Object).isRequired,
  onNavigate: PropTypes.func.isRequired,
  session: Options.propTypes.session.isRequired,
};

export default withSession(withRouter(OptionsWithTeacher));
