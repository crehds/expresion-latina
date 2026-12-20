/**
 * The home page's door to Novedades (odd/tasks/news-admin S4): the posters
 * visible today. RLS returns only those (show_from <= today <= show_until in
 * Lima), so a scheduled poster never reaches a visitor. A plain request, as the
 * catalog's, so the home page never downloads supabase-js. It resolves to a
 * result and never throws.
 */
import { fail, ok, toResultCode } from '../../../shared/backend/resultCodes';

export const NEWS_BUCKET = 'news';
export const NEWS_COLUMNS = 'id, image_path, description, show_from, show_until';

/** A row as the screens use it, with the public URL of its image. */
export const toNews = (row, imageUrl) => ({
  id: row.id,
  imagePath: row.image_path,
  url: imageUrl(NEWS_BUCKET, row.image_path),
  description: row.description,
  showFrom: row.show_from,
  showUntil: row.show_until,
});

// Newest start first, as the admin's list (S5).
const newestFirst = (a, b) => b.showFrom.localeCompare(a.showFrom);

export function createNewsAdapter(fetchRows, imageUrl) {
  return {
    listVisible: async () => {
      try {
        const rows = await fetchRows('news', NEWS_COLUMNS);
        return ok((rows ?? []).map((row) => toNews(row, imageUrl)).sort(newestFirst));
      } catch (error) {
        return fail(toResultCode(error));
      }
    },
  };
}

export default createNewsAdapter;
