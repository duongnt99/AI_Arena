import { HeadObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3";
import { prisma } from "@/lib/db/prisma";
import { deleteObject, putObject } from "@/lib/storage";
import { getEnv } from "@/config/env";
import { S3Client } from "@aws-sdk/client-s3";
import { assertLiveScreenMonitorAccess } from "@/server/domain/live-screen-monitor-access";
import { validatePublisherAccess } from "@/server/services/live-screen-service";
import type { Role } from "@/server/domain/permissions";

const PREFIX = "live-screen-thumbnails";
const MAX_BYTES = 256 * 1024;
const STALE_AFTER_MS = 120_000;

function s3() {
  const env = getEnv();
  return new S3Client({
    region: env.S3_REGION,
    endpoint: env.S3_ENDPOINT || undefined,
    forcePathStyle: env.S3_FORCE_PATH_STYLE !== "false",
    maxAttempts: 1,
    credentials:
      env.S3_ACCESS_KEY_ID && env.S3_SECRET_ACCESS_KEY
        ? { accessKeyId: env.S3_ACCESS_KEY_ID, secretAccessKey: env.S3_SECRET_ACCESS_KEY }
        : undefined,
  });
}

export function liveScreenThumbnailObjectKey(params: {
  competitionId: string;
  contestSessionId: string;
  registrationId: string;
}) {
  return `${PREFIX}/${params.competitionId}/${params.contestSessionId}/${params.registrationId}.jpg`;
}

async function matchCompetitionId(contestSessionId: string) {
  const match = await prisma.match.findUnique({
    where: { id: contestSessionId },
    select: { competitionId: true },
  });
  if (!match) throw new Error("Không tìm thấy phiên thi.");
  return match.competitionId;
}

export async function uploadLiveScreenThumbnail(params: {
  userId: string;
  contestSessionId: string;
  body: Buffer;
  contentType: string;
}) {
  if (!params.contentType.startsWith("image/")) {
    throw new Error("Thumbnail phải là ảnh.");
  }
  if (params.body.byteLength > MAX_BYTES) {
    throw new Error("Thumbnail vượt quá kích thước cho phép.");
  }
  const { registration } = await validatePublisherAccess({
    userId: params.userId,
    contestSessionId: params.contestSessionId,
  });
  const competitionId = await matchCompetitionId(params.contestSessionId);
  const objectKey = liveScreenThumbnailObjectKey({
    competitionId,
    contestSessionId: params.contestSessionId,
    registrationId: registration.id,
  });
  await putObject({
    body: params.body,
    contentType: params.contentType,
    filename: `${registration.id}.jpg`,
    prefix: `${PREFIX}/${competitionId}/${params.contestSessionId}`,
  });
  return { objectKey, registrationId: registration.id, updatedAt: new Date().toISOString() };
}

export async function deleteLiveScreenThumbnailForRegistration(params: {
  competitionId: string;
  contestSessionId: string;
  registrationId: string;
}) {
  const objectKey = liveScreenThumbnailObjectKey(params);
  try {
    await deleteObject(objectKey);
  } catch {
    // ignore missing object
  }
}

export async function assertCanReadLiveScreenThumbnail(params: {
  userId: string;
  roles: Role[];
  contestSessionId: string;
  registrationId: string;
}) {
  await assertLiveScreenMonitorAccess({
    userId: params.userId,
    roles: params.roles,
    contestSessionId: params.contestSessionId,
  });
  const match = await prisma.match.findUniqueOrThrow({
    where: { id: params.contestSessionId },
    select: { competitionId: true },
  });
  const registration = await prisma.registration.findFirst({
    where: { id: params.registrationId },
    select: { id: true },
  });
  if (!registration) throw new Error("Không tìm thấy hồ sơ dự thi.");
  const objectKey = liveScreenThumbnailObjectKey({
    competitionId: match.competitionId,
    contestSessionId: params.contestSessionId,
    registrationId: params.registrationId,
  });
  return { objectKey, competitionId: match.competitionId };
}

export async function getLiveScreenThumbnailHead(objectKey: string) {
  const env = getEnv();
  try {
    const head = await s3().send(
      new HeadObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }),
    );
    const updatedAt = head.LastModified?.toISOString() ?? null;
    const stale =
      !head.LastModified || Date.now() - head.LastModified.getTime() > STALE_AFTER_MS;
    return { exists: true, updatedAt, stale, contentType: head.ContentType ?? "image/jpeg" };
  } catch {
    return { exists: false, updatedAt: null, stale: true, contentType: "image/jpeg" };
  }
}

export async function getLiveScreenThumbnailBody(objectKey: string) {
  const env = getEnv();
  const result = await s3().send(new GetObjectCommand({ Bucket: env.S3_BUCKET, Key: objectKey }));
  const bytes = await result.Body?.transformToByteArray();
  if (!bytes) throw new Error("Không đọc được thumbnail.");
  return { body: Buffer.from(bytes), contentType: result.ContentType ?? "image/jpeg" };
}
