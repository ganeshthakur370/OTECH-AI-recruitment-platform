import jwt, { type SignOptions } from "jsonwebtoken";
import crypto from "crypto";
import { config } from "../config";
import { prisma } from "./prisma";
import { ApiError } from "./errors";

export interface AccessPayload {
  sub: string;
  email: string;
}

export function signAccessToken(payload: AccessPayload): string {
  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiresIn,
  } as SignOptions);
}

export function verifyAccessToken(token: string): AccessPayload {
  const payload = jwt.verify(token, config.jwt.accessSecret);
  if (
    typeof payload === "string" ||
    typeof payload.sub !== "string" ||
    typeof payload.email !== "string"
  ) {
    throw new Error("Invalid access token payload");
  }
  return { sub: payload.sub, email: payload.email };
}

export function hashRefreshToken(token: string): string {
  return crypto.createHash("sha256").update(token).digest("hex");
}

export async function createRefreshToken(
  recruiterId: string,
  expiresInDays = config.jwt.refreshExpiresInDays,
) {
  const token = crypto.randomBytes(48).toString("hex");
  const expiresAt = new Date(Date.now() + expiresInDays * 24 * 60 * 60 * 1000);
  await prisma.refreshToken.create({
    data: { token: hashRefreshToken(token), recruiterId, expiresAt },
  });
  return { token, expiresAt };
}

export async function rotateRefreshToken(
  oldToken: string,
  recruiterId: string,
) {
  const oldTokenHash = hashRefreshToken(oldToken);
  return prisma.$transaction(async (transaction) => {
    const previous = await transaction.refreshToken.findFirst({
      where: {
        token: oldTokenHash,
        recruiterId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
    });
    if (!previous)
      throw ApiError.unauthorized(
        "Refresh token is invalid, expired, or already used",
      );
    const consumed = await transaction.refreshToken.updateMany({
      where: {
        id: previous.id,
        token: oldTokenHash,
        recruiterId,
        revokedAt: null,
        expiresAt: { gt: new Date() },
      },
      data: { revokedAt: new Date() },
    });
    if (consumed.count !== 1)
      throw ApiError.unauthorized(
        "Refresh token is invalid, expired, or already used",
      );
    const lifetimeMs = Math.max(
      60 * 60 * 1000,
      previous.expiresAt.getTime() - previous.createdAt.getTime(),
    );
    const expiresAt = new Date(
      Date.now() +
        Math.min(
          lifetimeMs,
          config.jwt.refreshExpiresInDays * 24 * 60 * 60 * 1000,
        ),
    );
    const token = crypto.randomBytes(48).toString("hex");
    await transaction.refreshToken.create({
      data: { token: hashRefreshToken(token), recruiterId, expiresAt },
    });
    return { token, expiresAt };
  });
}

export async function revokeRefreshToken(token: string): Promise<void> {
  await prisma.refreshToken.updateMany({
    where: { token: hashRefreshToken(token), revokedAt: null },
    data: { revokedAt: new Date() },
  });
}
