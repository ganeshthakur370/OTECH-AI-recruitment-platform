import { prisma } from "../../lib/prisma";
import { ApiError } from "../../lib/errors";
import { emitRecruiterEvent } from "../../sockets";

const NOTIFICATION_SELECT = {
  id: true,
  type: true,
  title: true,
  body: true,
  read: true,
  link: true,
  createdAt: true,
} as const;

export async function listNotifications(recruiterId: string) {
  const [notifications, unreadCount] = await Promise.all([
    prisma.notification.findMany({
      where: { recruiterId },
      orderBy: { createdAt: "desc" },
      select: NOTIFICATION_SELECT,
      take: 50,
    }),
    prisma.notification.count({ where: { recruiterId, read: false } }),
  ]);
  return { notifications, unreadCount };
}

export async function markRead(recruiterId: string, notificationId: string) {
  const result = await prisma.notification.updateMany({
    where: { id: notificationId, recruiterId },
    data: { read: true },
  });
  if (!result.count) throw ApiError.notFound("Notification not found");
  const notification = await prisma.notification.findFirst({
    where: { id: notificationId, recruiterId },
    select: NOTIFICATION_SELECT,
  });
  const unreadCount = await prisma.notification.count({
    where: { recruiterId, read: false },
  });
  emitRecruiterEvent(recruiterId, "notifications:unread-count", {
    unreadCount,
  });
  return notification;
}

export async function markAllRead(recruiterId: string) {
  await prisma.notification.updateMany({
    where: { recruiterId, read: false },
    data: { read: true },
  });
  emitRecruiterEvent(recruiterId, "notifications:unread-count", {
    unreadCount: 0,
  });
  return { ok: true };
}

export async function getUnreadCount(recruiterId: string) {
  return prisma.notification.count({ where: { recruiterId, read: false } });
}

export async function createNotification(
  recruiterId: string,
  input: {
    type:
      | "INFO"
      | "SUCCESS"
      | "WARNING"
      | "ERROR"
      | "BATCH_PROGRESS"
      | "STAGE_CHANGE"
      | "INTERVIEW"
      | "AI";
    title: string;
    body: string;
    link?: string;
    metadata?: object;
  },
) {
  const recruiter = await prisma.recruiter.findUnique({
    where: { id: recruiterId },
    select: {
      notificationsEnabled: true,
      profile: { select: { notificationPrefs: true } },
    },
  });
  if (!recruiter?.notificationsEnabled) return null;
  const preferenceKey: Partial<Record<typeof input.type, string>> = {
    INFO: "general",
    SUCCESS: "general",
    WARNING: "general",
    ERROR: "general",
    AI: "general",
    STAGE_CHANGE: "candidateStages",
    INTERVIEW: "interviews",
    BATCH_PROGRESS: "resumeBatches",
  };
  const key = preferenceKey[input.type];
  const preferences =
    recruiter.profile?.notificationPrefs &&
    typeof recruiter.profile.notificationPrefs === "object" &&
    !Array.isArray(recruiter.profile.notificationPrefs)
      ? (recruiter.profile.notificationPrefs as Record<string, unknown>)
      : {};
  if (key && preferences[key] === false) return null;
  const notification = await prisma.notification.create({
    data: { recruiterId, ...input },
    select: NOTIFICATION_SELECT,
  });
  emitRecruiterEvent(recruiterId, "notifications:new", notification);
  return notification;
}
