import crypto from 'node:crypto';
import dotenv from 'dotenv';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
} from '@aws-sdk/client-s3';
import getS3Client, { getObjectStorageConfig } from '../config/backblaze.js';
import { buildObjectKey } from '../utils/objectStorage.js';
import {
  logObjectStorageError,
  toObjectStorageError,
} from '../utils/objectStorageErrors.js';

dotenv.config();

let config;
let objectKey;
let content;
let uploaded = false;
let operation = 'upload';

try {
  config = getObjectStorageConfig();
  objectKey = buildObjectKey(
    'posts',
    'backblaze-check.txt',
    crypto.randomUUID()
  );
  content = `Backblaze storage check ${crypto.randomUUID()}`;
  const client = getS3Client();

  await client.send(
    new PutObjectCommand({
      Bucket: config.bucket,
      Key: objectKey,
      Body: content,
      ContentType: 'text/plain',
    })
  );
  uploaded = true;

  operation = 'list';
  const listed = await client.send(
    new ListObjectsV2Command({
      Bucket: config.bucket,
      Prefix: objectKey,
      MaxKeys: 1,
    })
  );
  if (!listed.Contents?.some((item) => item.Key === objectKey)) {
    throw new Error(
      'The production-style check object was not returned by ListObjectsV2.'
    );
  }

  operation = 'download';
  const downloaded = await client.send(
    new GetObjectCommand({ Bucket: config.bucket, Key: objectKey })
  );
  const downloadedContent = await downloaded.Body.transformToString();
  if (downloadedContent !== content) {
    throw new Error(
      'The downloaded content did not match the uploaded check object.'
    );
  }

  operation = 'delete';
  await client.send(
    new DeleteObjectCommand({ Bucket: config.bucket, Key: objectKey })
  );
  uploaded = false;
  console.log(
    '[storage-check] Backblaze list, upload, download, and delete succeeded for a production-style posts/<UUID>.txt key.'
  );
} catch (error) {
  const storageError = toObjectStorageError(error, operation);
  logObjectStorageError(storageError, 'integration-check');
  console.error(
    storageError.publicMessage || 'Backblaze storage check failed.'
  );
  process.exitCode = 1;
} finally {
  if (uploaded && config && objectKey) {
    try {
      await getS3Client().send(
        new DeleteObjectCommand({ Bucket: config.bucket, Key: objectKey })
      );
    } catch (error) {
      const storageError = toObjectStorageError(error, 'delete');
      logObjectStorageError(storageError, 'integration-check-cleanup');
      console.error(
        'The temporary Backblaze storage check object could not be removed.'
      );
      process.exitCode = 1;
    }
  }
}
