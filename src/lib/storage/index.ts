import { randomUUID } from "node:crypto";
import { Readable } from "node:stream";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { getEnv } from "@/config/env";
import { sanitizeObjectKey } from "@/lib/utils";

function safeExtension(filename: string): string {
  const match = filename.toLowerCase().match(/(\.[a-z0-9]{1,8})$/);
  return match?.[1] ?? "";
}

/** Object key leaf for new uploads: UUID plus extension, never the original name. */
export function anonymousObjectLeaf(filename: string): string {
  return `${randomUUID()}${safeExtension(filename)}`;
}

function contentDispositionAttachment(filename: string): string {
  const cleaned = filename.replace(/["\r\n]/g, "").slice(0, 180) || "download";
  return `attachment; filename="${cleaned}"`;
}

function client() {
  const env = getEnv();
  return new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT || undefined,
    forcePathStyle: env.S3_FORCE_PATH_STYLE !== "false",
    maxAttempts: 1,
    credentials:
      env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
        ? {
            accessKeyId: env.S3_ACCESS_KEY_ID,
            secretAccessKey: env.S3_SECRET_ACCESS_KEY,
          }
        : undefined,
  });
}

export async function storageHealth(): Promise<"ok" | "error"> {
  const endpoint = getEnv().S3_ENDPOINT;
  if (!endpoint) return "error";
  try {
    const response = await fetch(endpoint, {
      method: "HEAD",
      cache: "no-store",
      signal: AbortSignal.timeout(800),
    });
    return response.status < 500 ? "ok" : "error";
  } catch {
    return "error";
  }
}

export async function putObject(params: {
  body: Buffer;
  contentType: string;
  filename: string;
  prefix: string;
  /** New uploads omit the original filename from the object key. */
  anonymousKey?: boolean;
}) {
  const env = getEnv();
  const leaf = params.anonymousKey ? anonymousObjectLeaf(params.filename) : sanitizeObjectKey(params.filename);
  const objectKey = `${params.prefix}/${leaf}`;
  await client().send(
    new PutObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey,
      Body: params.body,
      ContentType: params.contentType,
      ACL: undefined,
    }),
  );
  return { bucket: env.S3_BUCKET, objectKey };
}

export async function signedGetUrl(objectKey: string, expiresIn = 120, downloadFilename?: string) {
  const env = getEnv();
  return getSignedUrl(
    client(),
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey,
      ...(downloadFilename
        ? { ResponseContentDisposition: contentDispositionAttachment(downloadFilename) }
        : {}),
    }),
    { expiresIn },
  );
}

export async function deleteObject(objectKey: string) {
  const env = getEnv();
  await client().send(new DeleteObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }));
}

export async function getObjectReadable(objectKey: string): Promise<Readable> {
  const env = getEnv();
  const response = await client().send(
    new GetObjectCommand({
      Bucket: env.S3_BUCKET,
      Key: objectKey,
    }),
  );
  const body = response.Body;
  if (!body) {
    throw new Error("STORAGE_OBJECT_MISSING");
  }
  if (body instanceof Readable) {
    return body;
  }
  const streamLike = body as {
    transformToWebStream?: () => globalThis.ReadableStream;
    transformToByteArray?: () => Promise<Uint8Array>;
  };
  if (typeof streamLike.transformToWebStream === "function") {
    return Readable.fromWeb(streamLike.transformToWebStream() as import("stream/web").ReadableStream);
  }
  if (typeof streamLike.transformToByteArray === "function") {
    const bytes = await streamLike.transformToByteArray();
    return Readable.from(Buffer.from(bytes));
  }
  throw new Error("STORAGE_OBJECT_MISSING");
}
