/**
 * The images of one public Storage bucket, each named by a row of a table.
 *
 * An image and its row are two writes, and neither undoes the other by itself:
 * the image goes first under a new name, and it is deleted again when the
 * database refused the row, so a failure never leaves the row pointing at a
 * missing image. When the answer was lost (a network failure or a server error),
 * the row may have been written: both images stay. Deleting an image left behind
 * is best effort: a stray file costs storage, never a broken page.
 */
import { isLostAnswer, toResultCode } from './resultCodes';

const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };

export default function createImageBucket(name) {
  const discard = async (client, path) => {
    try {
      await client.storage.from(name).remove([path]);
    } catch {
      // Best effort: see the header.
    }
  };

  return {
    discard,
    /** Uploads `file`, then `writeRow(path)`, which resolves to `{ data, error }`. */
    uploadFor: async (client, file, writeRow) => {
      const path = `${crypto.randomUUID()}.${EXTENSIONS[file.type] ?? 'img'}`;
      const uploaded = await client.storage.from(name)
        .upload(path, file, { contentType: file.type, upsert: false });
      if (uploaded.error) return { data: null, error: uploaded.error };
      const answer = await writeRow(path);
      if (answer.error && !isLostAnswer(toResultCode(answer.error))) await discard(client, path);
      return answer;
    },
  };
}
