/**
 * A photo as the site needs it: JPEG, at most 1080 pixels on its longest side. A
 * phone's photo weighs several megabytes and carries where it was taken; what
 * comes out of the canvas is only the picture. Rejects when the browser cannot
 * read the file.
 */
const MAX_SIDE = 1080;
const QUALITY = 0.85;

export default async function toJpeg(file) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const context = canvas.getContext('2d');
  // JPEG has no transparency: without this a clear background turns black.
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  const blob = await new Promise((resolve) => { canvas.toBlob(resolve, 'image/jpeg', QUALITY); });
  if (!blob) throw new Error('the photo could not be converted');
  return blob;
}
