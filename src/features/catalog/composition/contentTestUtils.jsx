/**
 * Test helper: gives a component the ready content the provider would hand out,
 * with no network. The source is academy-shaped; it defaults to a month the
 * academy published, and a test that wants a deliberately uneven week passes
 * academy.fixture.json, beside it in src/data/__fixtures__, instead.
 */
import PropTypes from 'prop-types';
import { Fragment, useMemo } from 'react';

import academy from '../../../data/__fixtures__/academy.json';
import { ContentContext, readyContent } from './ContentProvider';

export function ContentTestProvider({ children, source = academy }) {
  const value = useMemo(() => readyContent(source), [source]);
  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

ContentTestProvider.propTypes = {
  children: PropTypes.node.isRequired,
  source: PropTypes.instanceOf(Object),
};

/** A `wrapper` for `render`: `Wrapper` (a router, say) around the content provider. */
export function withContent(Wrapper = Fragment, source = academy) {
  function WithContent({ children }) {
    return (
      <Wrapper>
        <ContentTestProvider source={source}>{children}</ContentTestProvider>
      </Wrapper>
    );
  }
  WithContent.propTypes = { children: PropTypes.node.isRequired };
  return WithContent;
}
