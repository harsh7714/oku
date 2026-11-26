import {
  getObjectFromStorage,
  isObjectKeyWithinConfiguredPrefix,
} from '../utils/objectStorage.js';
import {
  isMissingStoredObjectError,
  logObjectStorageError,
  respondWithObjectStorageError,
  toObjectStorageError,
} from '../utils/objectStorageErrors.js';

export const streamMedia = async (req, res) => {
  const { key } = req.query;

  if (typeof key !== 'string' || !key) {
    return res.status(400).json({ message: 'A media object key is required.' });
  }

  try {
    if (!isObjectKeyWithinConfiguredPrefix(key)) {
      return res.status(404).json({ message: 'Media not found.' });
    }

    const object = await getObjectFromStorage(key, req.headers.range);
    if (!object.Body) {
      return res.status(404).json({ message: 'Media not found.' });
    }

    if (object.ContentType) res.set('Content-Type', object.ContentType);
    if (object.ContentLength !== undefined) {
      res.set('Content-Length', String(object.ContentLength));
    }
    if (object.ContentRange) res.set('Content-Range', object.ContentRange);
    res.set('Accept-Ranges', 'bytes');
    res.set('Cache-Control', 'private, max-age=60');
    res.set('X-Content-Type-Options', 'nosniff');

    if (object.ContentRange) res.status(206);

    object.Body.on('error', (error) => {
      const storageError = toObjectStorageError(error, 'download');
      if (res.headersSent) {
        logObjectStorageError(storageError, 'download');
        res.destroy();
      } else {
        respondWithObjectStorageError(res, storageError, 'download');
      }
    });
    object.Body.pipe(res);
  } catch (error) {
    if (isMissingStoredObjectError(error)) {
      return res.status(404).json({ message: 'Media not found.' });
    }
    if (respondWithObjectStorageError(res, error, 'download')) return;

    console.error('[media] Unable to stream requested media', {
      errorCode: error?.name || 'Error',
    });
    return res.status(500).json({ message: 'Unable to load media.' });
  }
};
