import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

export const BUCKET = process.env.PHOTO_BUCKET;
export const s3 = new S3Client({});

/**
 * Presign only. No object body ever passes through Lambda, so this module never
 * grows a getObject/putObject that buffers bytes.
 * 15 minutes is long enough for a slow phone upload and short enough that a
 * leaked URL is worthless by the time anyone finds it.
 */
export async function presignPut(key, contentType) {
  return getSignedUrl(
    s3,
    // No ServerSideEncryption here on purpose: signing it would force the
    // browser to echo the x-amz-sse header or get a 403. The bucket's default
    // AES256 encryption covers the object either way.
    new PutObjectCommand({ Bucket: BUCKET, Key: key, ContentType: contentType }),
    { expiresIn: 900 },
  );
}

/**
 * Short-lived read URL, used only for form-check video playback in the coach's
 * review screen. The bucket stays fully private — no bucket policy, no ACL, no
 * CloudFront origin — so this signature is the only way to read an object.
 *
 * Same 15 minutes as the PUT. Treat the result as a bearer credential: anyone
 * holding the URL can fetch that one object until it expires, which is exactly
 * why it is minted per request instead of stored on the video item.
 */
export async function presignGet(key, { expiresIn = 900 } = {}) {
  return getSignedUrl(s3, new GetObjectCommand({ Bucket: BUCKET, Key: key }), { expiresIn });
}
