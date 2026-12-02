import PropTypes from 'prop-types';

/** The merged subscription row the admin panels read (see `mergeSubscriptions`). */
export const subscriptionShape = PropTypes.shape({
  id: PropTypes.string,
  personFullName: PropTypes.string,
  amount: PropTypes.number,
  createdAt: PropTypes.string,
  plans: PropTypes.arrayOf(PropTypes.shape({ courseId: PropTypes.string })),
});

export const courseListShape = PropTypes.arrayOf(PropTypes.shape({ id: PropTypes.string }));
