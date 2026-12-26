// The host's own client for a lane's bundled Garage.
//
// Separate from lanes.mjs, which has to stay importable without a dependency.
import { ListObjectsV2Command, S3Client } from '@aws-sdk/client-s3';

import { lane, STORAGE } from './lanes.mjs';

/**
 * The host reaches the lane's Garage on its published port, which is also the
 * app's S3_PUBLIC_URL — so a URL signed with this client is one the browser can
 * use.
 */
export const storageClient = (laneName) =>
  new S3Client({
    endpoint: `http://localhost:${lane(laneName).storagePort}`,
    region: STORAGE.region,
    credentials: {
      accessKeyId: STORAGE.accessKeyId,
      secretAccessKey: STORAGE.secretAccessKey,
    },
    forcePathStyle: true,
    // Mirrors Fresco's createS3Client: the SDK's default checksum on a
    // presigned PUT covers an empty body, and Garage rejects the real upload
    // as InvalidDigest.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED',
  });

/** The key of every object in the lane's bucket. */
export async function storedKeys(client) {
  const keys = [];
  let ContinuationToken;
  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: STORAGE.bucket, ContinuationToken }),
    );
    keys.push(...(page.Contents ?? []).map(({ Key }) => Key));
    ContinuationToken = page.NextContinuationToken;
  } while (ContinuationToken);
  return keys;
}
