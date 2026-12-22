/** Reseñas (odd/tasks/site-content-db S5): the opinions the home page shows. */
import { useContent } from '../../catalog/composition/ContentProvider';
import useSiteContentAdmin from '../composition/useSiteContentAdmin';
import ReviewForm from './ReviewForm';
import SiteItemsAdmin from './SiteItemsAdmin';
import { POSITION_LABEL, REVIEWS as copy } from './siteContentCopy';

const rowOf = (review) => ({
  title: review.author,
  body: review.text,
  meta: [review.source, `${POSITION_LABEL} ${review.position}`].filter(Boolean).join(' · '),
});

export default function ReviewsAdmin() {
  const admin = useSiteContentAdmin();
  const { reviews } = useContent();
  if (!admin) return null;

  return (
    <SiteItemsAdmin
      copy={copy}
      items={reviews}
      admin={admin.reviews}
      rowOf={rowOf}
      Form={ReviewForm}
    />
  );
}
