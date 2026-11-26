import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildObjectKey,
  createMediaUrl,
  extractObjectKeyFromMediaUrl,
  isObjectKeyWithinConfiguredPrefix,
} from '../src/utils/objectStorage.js';
import { toObjectStorageError } from '../src/utils/objectStorageErrors.js';

test('production object keys use the configured prefix and folder/UUID/extension layout', () => {
  const originalPrefix = process.env.BACKBLAZE_FILE_PREFIX;
  process.env.BACKBLAZE_FILE_PREFIX = 'oku/media/';

  try {
    const objectKey = buildObjectKey(
      'posts',
      'post-image.PNG',
      '018f3e4a-7b6c-7d8e-9f01-23456789abcd'
    );

    assert.equal(
      objectKey,
      'oku/media/posts/018f3e4a-7b6c-7d8e-9f01-23456789abcd.png'
    );
    assert.equal(isObjectKeyWithinConfiguredPrefix(objectKey), true);
    assert.equal(
      isObjectKeyWithinConfiguredPrefix('other/posts/file.png'),
      false
    );
  } finally {
    if (originalPrefix === undefined) delete process.env.BACKBLAZE_FILE_PREFIX;
    else process.env.BACKBLAZE_FILE_PREFIX = originalPrefix;
  }
});

test('stable media URLs round-trip production object keys', () => {
  const originalPrefix = process.env.BACKBLAZE_FILE_PREFIX;
  process.env.BACKBLAZE_FILE_PREFIX = 'oku/media';

  try {
    const objectKey =
      'oku/media/posts/018f3e4a-7b6c-7d8e-9f01-23456789abcd.png';
    assert.equal(
      extractObjectKeyFromMediaUrl(createMediaUrl(objectKey)),
      objectKey
    );
    assert.equal(
      extractObjectKeyFromMediaUrl('https://legacy.example/image.png'),
      null
    );
  } finally {
    if (originalPrefix === undefined) delete process.env.BACKBLAZE_FILE_PREFIX;
    else process.env.BACKBLAZE_FILE_PREFIX = originalPrefix;
  }
});

test('AccessDenied errors explain regular credentials, bucket, prefix, and permission checks', () => {
  const error = toObjectStorageError(
    { name: 'AccessDenied', message: 'Access denied' },
    'upload'
  );

  assert.match(error.publicMessage, /regular Backblaze application key/);
  assert.match(error.publicMessage, /not the Master Application Key/);
  assert.match(error.publicMessage, /BACKBLAZE_BUCKET_NAME/);
  assert.match(error.publicMessage, /BACKBLAZE_FILE_PREFIX/);
  assert.match(error.publicMessage, /writeFiles/);
});
