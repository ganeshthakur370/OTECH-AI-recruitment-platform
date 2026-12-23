import { Server as SocketIOServer } from "socket.io";
import type { Server as HttpServer } from "http";
import { verifyAccessToken } from "../lib/jwt";
import { prisma } from "../lib/prisma";
import { config } from "../config";

let socketServer: SocketIOServer | undefined;

export function initializeSockets(server: HttpServer): SocketIOServer {
  socketServer = new SocketIOServer(server, {
    cors: { origin: config.corsOrigin, credentials: true },
    maxHttpBufferSize: 1e6,
  });

  socketServer.use((socket, next) => {
    try {
      const authToken = socket.handshake.auth?.token;
      const header = socket.handshake.headers.authorization;
      const token =
        typeof authToken === "string"
          ? authToken
          : typeof header === "string"
            ? header.replace(/^Bearer\s+/i, "")
            : "";
      if (!token) return next(new Error("Authentication required"));
      const payload = verifyAccessToken(token);
      socket.data.recruiterId = payload.sub;
      next();
    } catch {
      next(new Error("Invalid or expired access token"));
    }
  });

  socketServer.on("connection", (socket) => {
    const recruiterId = socket.data.recruiterId as string;
    socket.join(`recruiter:${recruiterId}`);

    socket.on("join-job", async (jobId: unknown) => {
      if (typeof jobId !== "string" || jobId.length > 64) return;
      const ownedJob = await prisma.job.findFirst({
        where: { id: jobId, recruiterId },
        select: { id: true },
      });
      if (ownedJob) socket.join(`job:${jobId}`);
    });

    socket.on("leave-job", (jobId: unknown) => {
      if (typeof jobId === "string" && jobId.length <= 64)
        socket.leave(`job:${jobId}`);
    });
  });

  return socketServer;
}

export function emitRecruiterEvent(
  recruiterId: string,
  event: string,
  payload: unknown,
): void {
  socketServer?.to(`recruiter:${recruiterId}`).emit(event, payload);
}

export function emitJobEvent(
  jobId: string,
  event: string,
  payload: unknown,
): void {
  socketServer?.to(`job:${jobId}`).emit(event, payload);
}
