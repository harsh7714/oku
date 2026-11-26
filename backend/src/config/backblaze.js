import { S3Client } from '@aws-sdk/client-s3';

const REQUIRED_STORAGE_VARIABLES = [
  'BACKBLAZE_KEY_ID',
  'BACKBLAZE_APPLICATION_KEY',
  'BACKBLAZE_ENDPOINT',
  'BACKBLAZE_REGION',
  'BACKBLAZE_BUCKET_NAME',
];

let s3Client;

export class ObjectStorageConfigurationError extends Error {
  constructor(message) {
    super(message);
    this.name = 'ObjectStorageConfigurationError';
    this.isObjectStorageError = true;
    this.statusCode = 503;
    this.publicMessage = message;
  }
}

export const getObjectStorageConfig = () => {
  const missing = REQUIRED_STORAGE_VARIABLES.filter(
    (name) => !process.env[name]?.trim()
  );
  if (missing.length) {
    throw new ObjectStorageConfigurationError(
      `Backblaze B2 storage is not configured. Set ${missing.join(', ')} in the backend environment using values from the bucket configuration and a regular Backblaze application key.`
    );
  }

  let endpoint;
  try {
    endpoint = new URL(process.env.BACKBLAZE_ENDPOINT.trim());
  } catch {
    throw new ObjectStorageConfigurationError(
      'BACKBLAZE_ENDPOINT must be the exact S3-compatible endpoint shown in the Backblaze bucket configuration.'
    );
  }

  if (
    endpoint.protocol !== 'https:' ||
    endpoint.pathname !== '/' ||
    endpoint.search ||
    endpoint.hash
  ) {
    throw new ObjectStorageConfigurationError(
      'BACKBLAZE_ENDPOINT must be the HTTPS S3-compatible endpoint shown in the Backblaze bucket configuration, without a bucket path or query string.'
    );
  }

  if (!endpoint.hostname.toLowerCase().endsWith('.backblazeb2.com')) {
    throw new ObjectStorageConfigurationError(
      'BACKBLAZE_ENDPOINT must use the Backblaze B2 S3-compatible endpoint shown in the bucket configuration.'
    );
  }

  return {
    endpoint: endpoint.origin,
    region: process.env.BACKBLAZE_REGION.trim(),
    bucket: process.env.BACKBLAZE_BUCKET_NAME.trim(),
    credentials: {
      accessKeyId: process.env.BACKBLAZE_KEY_ID.trim(),
      secretAccessKey: process.env.BACKBLAZE_APPLICATION_KEY.trim(),
    },
  };
};

// Create the SDK client lazily after dotenv has loaded the backend environment.
const getS3Client = () => {
  if (!s3Client) {
    const config = getObjectStorageConfig();
    s3Client = new S3Client({
      endpoint: config.endpoint,
      region: config.region,
      forcePathStyle: true,
      credentials: config.credentials,
    });
  }
  return s3Client;
};

export default getS3Client;
