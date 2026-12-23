import { Request, Response } from "express";
import * as authService from "./service";
import {
  hashRefreshToken,
  rotateRefreshToken,
  revokeRefreshToken,
  signAccessToken,
} from "../../lib/jwt";
import { ApiError } from "../../lib/errors";
import { prisma } from "../../lib/prisma";
import { config } from "../../config";

const REFRESH_COOKIE = "otech_refresh";
const cookieOptions = (
  maxAge = config.jwt.refreshExpiresInDays * 24 * 60 * 60 * 1000,
) => ({
  httpOnly: true,
  secure: config.cookies.secure,
  sameSite: config.cookies.sameSite,
  path: "/api/v1/auth",
  maxAge,
});

function setRefreshCookie(
  res: Response,
  token: string,
  expiresAt?: Date,
): void {
  const maxAge = expiresAt
    ? Math.max(0, expiresAt.getTime() - Date.now())
    : undefined;
  res.cookie(REFRESH_COOKIE, token, cookieOptions(maxAge));
}

export async function register(req: Request, res: Response): Promise<void> {
  const result = await authService.register(req.body);
  setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
  res
    .status(201)
    .json({ recruiter: result.recruiter, accessToken: result.accessToken });
}

export async function login(req: Request, res: Response): Promise<void> {
  const result = await authService.login(req.body);
  setRefreshCookie(res, result.refreshToken, result.refreshExpiresAt);
  res.json({ recruiter: result.recruiter, accessToken: result.accessToken });
}

export async function refresh(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies?.[REFRESH_COOKIE] ?? req.body.refreshToken;
  if (!refreshToken) throw ApiError.unauthorized("Refresh token is missing");
  const record = await prisma.refreshToken.findUnique({
    where: { token: hashRefreshToken(refreshToken) },
  });
  if (!record || record.revokedAt || record.expiresAt <= new Date())
    throw ApiError.unauthorized("Refresh token is invalid or expired");
  const next = await rotateRefreshToken(refreshToken, record.recruiterId);
  const recruiter = await prisma.recruiter.findUnique({
    where: { id: record.recruiterId },
    select: {
      id: true,
      email: true,
      fullName: true,
      company: true,
      avatarUrl: true,
      isDemo: true,
    },
  });
  if (!recruiter) throw ApiError.unauthorized();
  setRefreshCookie(res, next.token, next.expiresAt);
  res.json({
    accessToken: signAccessToken({ sub: recruiter.id, email: recruiter.email }),
    recruiter,
  });
}

export async function logout(req: Request, res: Response): Promise<void> {
  const refreshToken = req.cookies?.[REFRESH_COOKIE] ?? req.body.refreshToken;
  if (refreshToken) await revokeRefreshToken(refreshToken);
  res.clearCookie(REFRESH_COOKIE, { ...cookieOptions(), maxAge: undefined });
  res.json({ ok: true });
}

export async function me(req: Request, res: Response): Promise<void> {
  const recruiter = await prisma.recruiter.findUnique({
    where: { id: req.user!.id },
    select: {
      id: true,
      email: true,
      fullName: true,
      company: true,
      avatarUrl: true,
      jobTitle: true,
      phone: true,
      department: true,
      location: true,
      intro: true,
      linkedin: true,
      coverUrl: true,
      isDemo: true,
    },
  });
  if (!recruiter) throw ApiError.unauthorized();
  res.json({ recruiter });
}
