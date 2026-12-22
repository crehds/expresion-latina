/**
 * The YouTube videos the site shows. Only the id of a video is stored, so what
 * a person typed never reaches the page as an address.
 */

/** The address of YouTube's player in its privacy-enhanced mode. */
export const YOUTUBE_EMBED = 'https://www.youtube-nocookie.com/embed/';

const ID = /^[\w-]{11}$/;
const SITES = ['youtube.com', 'www.youtube.com', 'm.youtube.com'];

/** The id of the video a YouTube link points at, or null when it points at none. */
export function youtubeIdOf(link) {
  const text = link.trim();
  let url;
  try {
    // A phone often copies the address without its https://.
    url = new URL(/^[a-z]+:/i.test(text) ? text : `https://${text}`);
  } catch {
    return null;
  }
  let id = null;
  if (url.hostname === 'youtu.be') {
    id = url.pathname.slice(1);
  } else if (SITES.includes(url.hostname)) {
    id = url.searchParams.get('v') ?? /^\/(?:shorts|live|embed)\/([^/]+)/.exec(url.pathname)?.[1];
  }
  return ID.test(id ?? '') ? id : null;
}
