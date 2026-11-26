const OPERATION_LABELS = {
  upload: { label: 'upload', permission: 'writeFiles' },
  download: { label: 'download', permission: 'readFiles' },
  delete: { label: 'delete', permission: 'deleteFiles' },
  list: { label: 'list', permission: 'listFiles' },
};

const getErrorCode = (error) =>
  error?.Code || error?.code || error?.name || 'ObjectStorageError';

const permissionMessage = (operation) => {
  const { label, permission } = OPERATION_LABELS[operation] || {
    label: 'access',
    permission: 'the permission required for this operation',
  };

  return `Backblaze denied the media ${label}. Verify that BACKBLAZE_KEY_ID and BACKBLAZE_APPLICATION_KEY belong to an enabled regular Backblaze application key (not the Master Application Key), that the key can access BACKBLAZE_BUCKET_NAME, that its allowed filename prefix covers BACKBLAZE_FILE_PREFIX when set plus the generated folder/<UUID>.<extension> path, and that it grants ${permission}.`;
};

export const toObjectStorageError = (error, operation) => {
  if (error?.isObjectStorageError) {
    error.operation ||= operation;
    return error;
  }

  const code = getErrorCode(error);
  const normalized = new Error(
    error?.message || 'Object storage request failed'
  );
  normalized.name = code;
  normalized.cause = error;
  normalized.isObjectStorageError = true;
  normalized.operation = operation;

  if (['AccessDenied', 'Forbidden', 'Unauthorized'].includes(code)) {
    normalized.statusCode = 502;
    normalized.publicMessage = permissionMessage(operation);
  } else if (
    ['InvalidAccessKeyId', 'SignatureDoesNotMatch', 'InvalidToken'].includes(
      code
    )
  ) {
    normalized.statusCode = 502;
    normalized.publicMessage =
      'Backblaze rejected the configured credentials or request signature. Confirm BACKBLAZE_KEY_ID and BACKBLAZE_APPLICATION_KEY are a matching regular application key pair, and that BACKBLAZE_ENDPOINT and BACKBLAZE_REGION exactly match the bucket configuration.';
  } else if (
    [
      'NoSuchBucket',
      'PermanentRedirect',
      'AuthorizationHeaderMalformed',
    ].includes(code)
  ) {
    normalized.statusCode = 502;
    normalized.publicMessage =
      'Backblaze could not locate the configured bucket for this request. Confirm BACKBLAZE_BUCKET_NAME, BACKBLAZE_ENDPOINT, and BACKBLAZE_REGION exactly match the bucket configuration.';
  } else {
    normalized.statusCode = 502;
    normalized.publicMessage = `Backblaze could not complete the media ${OPERATION_LABELS[operation]?.label || 'storage'} request. Check the backend storage configuration and try again.`;
  }

  return normalized;
};

export const logObjectStorageError = (error, operation) => {
  const cause = error?.cause || error;
  const metadata = cause?.$metadata || {};
  const config = {
    operation,
    errorCode: getErrorCode(cause),
    httpStatusCode: metadata.httpStatusCode,
    requestId: metadata.requestId,
    extendedRequestId: metadata.extendedRequestId,
    bucket: process.env.BACKBLAZE_BUCKET_NAME || undefined,
    region: process.env.BACKBLAZE_REGION || undefined,
  };

  console.error('[object-storage] Backblaze request failed', config);
};

export const respondWithObjectStorageError = (res, error, operation) => {
  if (!error?.isObjectStorageError) return false;

  logObjectStorageError(error, operation || error.operation);
  res.status(error.statusCode || 502).json({
    message:
      error.publicMessage || 'Backblaze could not complete the media request.',
  });
  return true;
};

export const isMissingStoredObjectError = (error) =>
  ['NoSuchKey', 'NotFound', 'NoSuchObject'].includes(getErrorCode(error));
