import { Component } from 'react';

import BackendContext from '../../shared/backend/BackendContext';
import TeacherProfileOverlay from '../Teachers/components/TeacherProfileOverlay';
import Hero from './components/Hero';
import PosterStrip from './components/PosterStrip';
import ReviewsStrip from './components/ReviewsStrip';
import TodayStrip from './components/TodayStrip';

import './css/home.css';

/**
 * The home page. Its "Novedades" are the posters the admin shows today
 * (odd/tasks/news-admin S4): with none, or none that could be read, or no
 * backend at all, the section is left out.
 */
export default class Home extends Component {
  // eslint-disable-next-line react/static-property-placement -- a class reads one context this way
  static contextType = BackendContext;

  constructor(props) {
    super(props);
    this.state = {
      posters: [],
    };
  }

  componentDidMount() {
    this.mounted = true;
    this.handlePosters();
  }

  componentWillUnmount() {
    // handlePosters resolves after an await: no state is set once the page is left.
    this.mounted = false;
  }

  handlePosters = async () => {
    const { services } = this.context;
    const news = services?.news;
    if (!news) return;
    const result = await news.listVisible();
    if (this.mounted && result.ok) this.setState({ posters: result.data });
  };

  render() {
    const {
      posters,
    } = this.state;
    // The profile is a sibling of the page, not a wrapper around it, so the search
    // changing never rebuilds Home: the posters are not fetched again and the scroll
    // stays put.
    return (
      <>
        <main className="home">
          <Hero />

          {posters.length > 0 && (
            <section className="home__posters" aria-labelledby="home-posters-heading">
              <h2 className="heading-md home__posters-heading" id="home-posters-heading">
                Novedades
              </h2>
              <PosterStrip posters={posters} />
            </section>
          )}

          <div className="home__band">
            <TodayStrip />
          </div>

          <ReviewsStrip />
        </main>
        <TeacherProfileOverlay />
      </>
    );
  }
}
