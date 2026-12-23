import { prisma } from "../../lib/prisma";
import { hashPassword, verifyPassword } from "../../lib/hash";
import { signAccessToken, createRefreshToken } from "../../lib/jwt";
import { ApiError } from "../../lib/errors";
import { config } from "../../config";
import { RegisterInput, LoginInput } from "./schema";

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MINUTES = 15;

export async function register(input: RegisterInput) {
  const existing = await prisma.recruiter.findUnique({
    where: { email: input.email.toLowerCase() },
  });
  if (existing)
    throw ApiError.conflict("An account with this email already exists");

  const passwordHash = await hashPassword(input.password);
  const recruiter = await prisma.recruiter.create({
    data: {
      email: input.email.toLowerCase(),
      passwordHash,
      fullName: input.fullName,
      company: input.company || null,
      profile: { create: {} },
      scoringProfiles: { create: {} },
    },
    select: {
      id: true,
      email: true,
      fullName: true,
      company: true,
      isDemo: true,
    },
  });

  const accessToken = signAccessToken({
    sub: recruiter.id,
    email: recruiter.email,
  });
  const refresh = await createRefreshToken(recruiter.id);
  return {
    recruiter,
    accessToken,
    refreshToken: refresh.token,
    refreshExpiresAt: refresh.expiresAt,
  };
}

export async function login(input: LoginInput) {
  const recruiter = await prisma.recruiter.findUnique({
    where: { email: input.email.toLowerCase() },
  });
  if (!recruiter) throw ApiError.unauthorized("Invalid email or password");

  if (recruiter.lockedUntil && recruiter.lockedUntil > new Date()) {
    const mins = Math.ceil(
      (recruiter.lockedUntil.getTime() - Date.now()) / 60000,
    );
    throw ApiError.tooMany(`Account locked. Try again in ${mins} minute(s)`);
  }

  const valid = await verifyPassword(input.password, recruiter.passwordHash);
  if (!valid) {
    const attempts = recruiter.failedLoginAttempts + 1;
    const lock =
      attempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCK_MINUTES * 60000)
        : null;
    await prisma.recruiter.update({
      where: { id: recruiter.id },
      data: { failedLoginAttempts: lock ? 0 : attempts, lockedUntil: lock },
    });
    if (lock)
      throw ApiError.tooMany(
        "Too many failed attempts. Account locked for 15 minutes.",
      );
    throw ApiError.unauthorized("Invalid email or password");
  }

  await prisma.recruiter.update({
    where: { id: recruiter.id },
    data: { failedLoginAttempts: 0, lockedUntil: null },
  });

  const accessToken = signAccessToken({
    sub: recruiter.id,
    email: recruiter.email,
  });
  const refresh = await createRefreshToken(
    recruiter.id,
    config.jwt.refreshExpiresInDays,
  );
  return {
    recruiter: {
      id: recruiter.id,
      email: recruiter.email,
      fullName: recruiter.fullName,
      company: recruiter.company,
      avatarUrl: recruiter.avatarUrl,
      isDemo: recruiter.isDemo,
    },
    accessToken,
    refreshToken: refresh.token,
    refreshExpiresAt: refresh.expiresAt,
  };
}

export async function changePassword(
  recruiterId: string,
  currentPassword: string,
  newPassword: string,
) {
  const recruiter = await prisma.recruiter.findUnique({
    where: { id: recruiterId },
  });
  if (!recruiter) throw ApiError.unauthorized();
  const valid = await verifyPassword(currentPassword, recruiter.passwordHash);
  if (!valid) throw ApiError.badRequest("Current password is incorrect");
  const passwordHash = await hashPassword(newPassword);
  await prisma.$transaction([
    prisma.recruiter.update({
      where: { id: recruiterId },
      data: { passwordHash, passwordChangedAt: new Date() },
    }),
    prisma.refreshToken.updateMany({
      where: { recruiterId, revokedAt: null },
      data: { revokedAt: new Date() },
    }),
  ]);
  return { ok: true };
}
