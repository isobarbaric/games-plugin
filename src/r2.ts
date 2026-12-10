import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export interface AssetStorage {
  uploadUrl(key: string, mime: string, bytes: number): Promise<string>;
  read(key: string, bytes: number): Promise<Buffer>;
  put(key: string, mime: string, data: Buffer): Promise<void>;
}

let storage: AssetStorage | undefined;
export function r2Storage(): AssetStorage {
  if (storage) return storage;
  const { R2_ACCOUNT_ID, R2_BUCKET, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY } = process.env;
  if (!R2_ACCOUNT_ID || !R2_BUCKET || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY) throw new Error('R2 is not configured.');
  const client = new S3Client({
    region: 'auto', endpoint: `https://${R2_ACCOUNT_ID}.r2.cloudflarestorage.com`, forcePathStyle: true,
    credentials: { accessKeyId: R2_ACCESS_KEY_ID, secretAccessKey: R2_SECRET_ACCESS_KEY },
    requestChecksumCalculation: 'WHEN_REQUIRED', responseChecksumValidation: 'WHEN_REQUIRED',
  });
  storage = {
    uploadUrl: (Key, ContentType, ContentLength) => getSignedUrl(client,
      new PutObjectCommand({ Bucket: R2_BUCKET, Key, ContentType, ContentLength }),
      { expiresIn: 900, signableHeaders: new Set(['content-type', 'content-length']) }),
    async read(Key, bytes) {
      const response = await client.send(new GetObjectCommand({ Bucket: R2_BUCKET, Key, Range: `bytes=0-${bytes}` }));
      if (!response.Body) throw new Error('Empty object');
      return Buffer.from(await response.Body.transformToByteArray());
    },
    async put(Key, ContentType, Body) {
      await client.send(new PutObjectCommand({ Bucket: R2_BUCKET, Key, ContentType, Body }));
    },
  };
  return storage;
}
