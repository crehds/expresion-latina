import { publicStorageUrl } from '../shared/backend/client';

/**
 * The first photos and videos of the site are files of this repository, and the
 * database names them (`teachers.image_key`, `videos.asset_key`): these maps turn
 * those names into bundled URLs. Newer ones are uploaded photos and YouTube
 * links, so nothing is added to these folders.
 */
function byFileName(modules) {
  return Object.freeze(Object.fromEntries(
    Object.entries(modules).map(([filePath, url]) => [filePath.split('/').pop(), url]),
  ));
}

export const TEACHER_IMAGES = byFileName(
  import.meta.glob('../assets/images/teachers/*.{jpg,jpeg,png,webp,avif}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
);

export const VIDEO_ASSETS = byFileName(
  import.meta.glob('../assets/videos/*.{mp4,webm}', {
    eager: true,
    query: '?url',
    import: 'default',
  }),
);

/** @returns {string|undefined} bundled URL, or undefined when the file is missing */
export function resolveTeacherImage(imageKey) {
  return TEACHER_IMAGES[imageKey];
}

export const TEACHER_PHOTOS_BUCKET = 'teacher-photos';

/**
 * The photo of a teacher: the one uploaded in the administration, or the file of
 * the repository that `imageKey` names.
 */
export function teacherPhoto(photoPath, imageKey) {
  return photoPath
    ? publicStorageUrl(TEACHER_PHOTOS_BUCKET, photoPath)
    : resolveTeacherImage(imageKey);
}

/** @returns {string|undefined} bundled URL, or undefined when the file is missing */
export function resolveVideoAsset(assetKey) {
  return VIDEO_ASSETS[assetKey];
}
