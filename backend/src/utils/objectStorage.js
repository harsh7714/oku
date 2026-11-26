import crypto from 'node:crypto';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import getS3Client, { getObjectStorageConfig } from '../config/backblaze.js';
import { toObjectStorageError } from './objectStorageErrors.js';

const MEDIA_ROUTE = '/api/media';

export const normalizeFilePrefix = (
  value = process.env.BACKBLAZE_FILE_PREFIX || ''
) => {
  const prefix = value
    .trim()
    .replaceAll('\\', '/')
    .replace(/^\/+|\/+$/g, '');
  const segments = prefix ? prefix.split('/') : [];

  if (
    segments.some((segment) => !segment || segment === '.' || segment === '..')
  ) {
    const error = new Error(
      'BACKBLAZE_FILE_PREFIX must be a relative object-key prefix without empty, dot, or parent-directory segments.'
    );
    error.name = 'ObjectStorageConfigurationError';
    error.isObjectStorageError = true;
    error.statusCode = 503;
    error.publicMessage = error.message;
    throw error;
  }

  return segments.join('/');
};

export const buildObjectKey = (folder, fileName, id = crypto.randomUUID()) => {
  const normalizedFolder = String(folder || '')
    .trim()
    .replaceAll('\\', '/');
  if (!/^[a-z0-9_-]+$/i.test(normalizedFolder)) {
    throw new Error(
      'Object storage folder must be a single safe path segment.'
    );
  }

  const extension = path.extname(String(fileName || '')).toLowerCase();
  const prefix = normalizeFilePrefix();
  return [prefix, normalizedFolder, `${id}${extension}`]
    .filter(Boolean)
    .join('/');
};

export const isObjectKeyWithinConfiguredPrefix = (key) => {
  const prefix = normalizeFilePrefix();
  return !prefix || key.startsWith(`${prefix}/`);
};

const assertObjectKeyAllowed = (key) => {
  if (!key || !isObjectKeyWithinConfiguredPrefix(key)) {
    const error = new Error(
      'The object key is outside the configured BACKBLAZE_FILE_PREFIX.'
    );
    error.name = 'ObjectStoragePrefixError';
    error.isObjectStorageError = true;
    error.statusCode = 403;
    error.publicMessage =
      'The requested media path is outside BACKBLAZE_FILE_PREFIX. Confirm that the configured filename prefix includes the complete generated object path.';
    throw error;
  }
};

export const createMediaUrl = (key) =>
  `${MEDIA_ROUTE}?key=${encodeURIComponent(key)}`;

export const extractObjectKeyFromMediaUrl = (mediaUrl) => {
  if (!mediaUrl) return null;

  let key;
  try {
    const parsed = new URL(mediaUrl, 'http://object-storage.local');
    if (parsed.pathname !== MEDIA_ROUTE) return null;

    key = parsed.searchParams.get('key');
  } catch {
    return null;
  }

  return key && isObjectKeyWithinConfiguredPrefix(key) ? key : null;
};

const runStorageOperation = async (operation, command) => {
  try {
    // Validate configuration before creating the client or sending a request.
    const config = getObjectStorageConfig();
    const output = await getS3Client().send(command(config.bucket));
    return output;
  } catch (error) {
    throw toObjectStorageError(error, operation);
  }
};

export const uploadFileToObjectStorage = async (file, folder = 'uploads') => {
  let key;
  try {
    key = buildObjectKey(folder, file.originalname);
  } catch (error) {
    throw toObjectStorageError(error, 'upload');
  }

  await runStorageOperation(
    'upload',
    (bucket) =>
      new PutObjectCommand({
        Bucket: bucket,
        Key: key,
        Body: file.buffer,
        ContentType: file.detectedMime || file.mimetype,
      })
  );

  return { key, url: createMediaUrl(key) };
};

export const getObjectFromStorage = async (key, range) => {
  try {
    assertObjectKeyAllowed(key);
  } catch (error) {
    throw toObjectStorageError(error, 'download');
  }
  return runStorageOperation(
    'download',
    (bucket) => new GetObjectCommand({ Bucket: bucket, Key: key, Range: range })
  );
};

export const deleteFileFromObjectStorage = async (mediaUrl) => {
  let key;
  try {
    key = extractObjectKeyFromMediaUrl(mediaUrl);
  } catch (error) {
    throw toObjectStorageError(error, 'delete');
  }
  if (!key) return;

  await runStorageOperation(
    'delete',
    (bucket) => new DeleteObjectCommand({ Bucket: bucket, Key: key })
  );
};
