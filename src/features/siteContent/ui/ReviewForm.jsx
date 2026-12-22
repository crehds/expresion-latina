/** The form of one review: who wrote it, what it says and, if known, where it was left. */
import PropTypes from 'prop-types';

import SiteItemForm from './SiteItemForm';
import { REVIEWS as copy } from './siteContentCopy';

// The sites the table takes (20261226120000_site_content.sql).
const LINK = /^https:\/\/([a-z0-9-]+\.)*(instagram\.com|facebook\.com|google\.com|goo\.gl|share\.google|g\.page|g\.co|tiktok\.com)\/[^\s"'<>]*$/;

const read = (values) => {
  const author = values.author.trim();
  const text = values.text.trim();
  const sourceUrl = values.link.trim() || null;
  if (!author) return { problem: copy.AUTHOR_REQUIRED };
  if (!text) return { problem: copy.TEXT_REQUIRED };
  if (sourceUrl && !LINK.test(sourceUrl)) return { problem: copy.LINK_INVALID };
  return {
    fields: {
      author, text, source: values.source.trim() || null, sourceUrl,
    },
  };
};

export default function ReviewForm({
  item: review = undefined, position, onSave, onCancel,
}) {
  return (
    <SiteItemForm
      initial={{
        author: review?.author ?? '',
        text: review?.text ?? '',
        source: review?.source ?? '',
        link: review?.sourceUrl ?? '',
      }}
      position={position}
      read={read}
      createLabel={review ? undefined : copy.CREATE}
      onSave={onSave}
      onCancel={onCancel}
    >
      {(control) => (
        <>
          {control('author', { label: copy.AUTHOR_LABEL, hint: copy.AUTHOR_HINT, maxLength: 80 })}
          {control('text', {
            label: copy.TEXT_LABEL, as: 'textarea', rows: 5, maxLength: 600,
          })}
          {control('source', { label: copy.SOURCE_LABEL, placeholder: copy.SOURCE_EXAMPLE, maxLength: 40 })}
          {control('link', {
            label: copy.LINK_LABEL, hint: copy.LINK_HINT, type: 'url', maxLength: 500,
          })}
        </>
      )}
    </SiteItemForm>
  );
}

ReviewForm.propTypes = {
  item: PropTypes.shape({
    author: PropTypes.string.isRequired,
    text: PropTypes.string.isRequired,
    source: PropTypes.string,
    sourceUrl: PropTypes.string,
  }),
  position: PropTypes.number.isRequired,
  onSave: PropTypes.func.isRequired,
  onCancel: PropTypes.func.isRequired,
};
