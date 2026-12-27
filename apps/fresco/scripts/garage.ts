import { PutBucketCorsCommand, S3Client } from '@aws-sdk/client-s3';

// Both fixed by the deployment's garage service and its configuration.
export const S3_BUCKET = 'assets';
export const S3_REGION = 'us-east-1';

// Credentials for development and for the end-to-end suite, in Garage's own key
// formats, safe to commit.
export const S3_ACCESS_KEY_ID = 'GK7264a84895442c56d7af713e';
export const S3_SECRET_ACCESS_KEY =
  '44ddf3da7d056e03767853bba63c422fd60365b6a613c6d367b2b83ab94e55eb';

/**
 * Everything that `docker-compose.prod.yml` interpolates. Compose checks the
 * variables of every service, so those of the services that are never started
 * are set too, with values that show that they were never used.
 */
export const garageComposeEnvironment = {
  FRESCO_DOMAIN: 'fresco.invalid',
  ACME_EMAIL: 'nobody@fresco.invalid',
  GARAGE_ACCESS_KEY_ID: S3_ACCESS_KEY_ID,
  GARAGE_SECRET_ACCESS_KEY: S3_SECRET_ACCESS_KEY,
};

export const createGarageClient = (endpoint: string) =>
  new S3Client({
    endpoint,
    region: S3_REGION,
    credentials: {
      accessKeyId: S3_ACCESS_KEY_ID,
      secretAccessKey: S3_SECRET_ACCESS_KEY,
    },
    forcePathStyle: true,
  });

/**
 * Lets a page of any origin upload to the bucket and read from it through
 * presigned URLs. The store can be reached from this computer only. Replaces
 * the bucket's CORS rule, so it can be repeated.
 */
export async function allowBrowsers(client: S3Client) {
  await client.send(
    new PutBucketCorsCommand({
      Bucket: S3_BUCKET,
      CORSConfiguration: {
        CORSRules: [
          {
            AllowedOrigins: ['*'],
            AllowedMethods: ['GET', 'PUT', 'HEAD'],
            AllowedHeaders: ['*'],
            ExposeHeaders: ['ETag'],
            MaxAgeSeconds: 3600,
          },
        ],
      },
    }),
  );
}
