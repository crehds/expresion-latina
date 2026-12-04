import { Route, Routes } from 'react-router-dom';

import { useContent } from '../../features/catalog/composition/ContentProvider';
import { DanceVideos, Genres } from './components';

function DanceGenres() {
  const { classGenres } = useContent();

  return (
    <Routes>
      <Route path="/" element={<Genres danceGenres={classGenres} />} />
      {/* Addressed by slug: a display name like "Latin Urban" arrives
          percent-encoded and matches no genre. */}
      <Route path="/:genreSlug/videos" element={<DanceVideos />} />
    </Routes>
  );
}

export default DanceGenres;
