import { afterAll, describe, expect, it } from "vitest";
import request from "supertest";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { mkdir, rm, writeFile } from "node:fs/promises";
import { app } from "../index";
import { prisma } from "../lib/prisma";
import { createPdfResumeFixture } from "../modules/resumes/testFixtures";

const databaseUrl = process.env.TEST_DATABASE_URL;
const runIntegration = databaseUrl ? describe : describe.skip;
const testUploadDir = path.resolve(process.cwd(), ".test-uploads");

runIntegration(
  "OTech API end-to-end smoke path (requires TEST_DATABASE_URL)",
  () => {
    let recruiterId: string | null = null;
    let refreshCookie = "";
    let accessToken = "";

    afterAll(async () => {
      if (recruiterId) {
        await prisma.recruiter
          .delete({ where: { id: recruiterId } })
          .catch(() => undefined);
      }
      await prisma.$disconnect();
      await rm(testUploadDir, { recursive: true, force: true });
    });

    it("registers, authenticates, creates a job, processes a resume, updates ATS, confirms AI action and returns analytics", async () => {
      const email = `otech-smoke-${randomUUID()}@example.test`;
      const password = "SmokeTest2026!";
      const registration = await request(app)
        .post("/api/v1/auth/register")
        .send({
          fullName: "OTech Integration Recruiter",
          email,
          password,
          company: "OTech Test Studio",
        });
      expect(registration.status).toBe(201);
      expect(registration.body.accessToken).toEqual(expect.any(String));
      recruiterId = registration.body.recruiter.id as string;
      accessToken = registration.body.accessToken as string;
      const cookieHeaders = ([] as string[]).concat(
        registration.headers["set-cookie"] ?? [],
      );
      refreshCookie =
        cookieHeaders
          .find((cookie) => cookie.startsWith("otech_refresh="))
          ?.split(";")[0] ?? "";
      expect(refreshCookie).toContain("otech_refresh=");

      const login = await request(app)
        .post("/api/v1/auth/login")
        .send({ email, password, rememberMe: true });
      expect(login.status).toBe(200);
      expect(login.body.accessToken).toEqual(expect.any(String));
      accessToken = login.body.accessToken as string;
      const loginCookies = ([] as string[]).concat(
        login.headers["set-cookie"] ?? [],
      );
      refreshCookie =
        loginCookies
          .find((cookie) => cookie.startsWith("otech_refresh="))
          ?.split(";")[0] ?? refreshCookie;

      const refresh = await request(app)
        .post("/api/v1/auth/refresh")
        .set("Cookie", refreshCookie)
        .send({});
      expect(refresh.status).toBe(200);
      expect(refresh.body.accessToken).toEqual(expect.any(String));
      accessToken = refresh.body.accessToken as string;
      const auth = { Authorization: `Bearer ${accessToken}` };

      const jobResponse = await request(app)
        .post("/api/v1/jobs")
        .set(auth)
        .send({
          title: "Senior Backend Engineer",
          description:
            "Build and maintain secure backend services using Java, Spring Boot and PostgreSQL.",
          department: "Engineering",
          location: "Remote",
          employmentType: "FULL_TIME",
          experienceMin: 4,
          experienceMax: 8,
          status: "ACTIVE",
        });
      expect(jobResponse.status).toBe(201);
      const jobId = jobResponse.body.id as string;
      expect(jobId).toEqual(expect.any(String));

      const leaseBatch = await prisma!.resumeBatch.create({
        data: { recruiterId: recruiterId!, jobId, totalFiles: 1 },
      });
      const leaseFile = await prisma!.batchFile.create({
        data: { batchId: leaseBatch.id, originalName: "lease-test.pdf" },
      });
      const [replicaA, replicaB] = await Promise.all([
        prisma!.resumeBatch.updateMany({
          where: { id: leaseBatch.id, status: "QUEUED" },
          data: {
            status: "PROCESSING",
            workerId: "smoke-api-instance:claim-a",
            lockedAt: new Date(),
          },
        }),
        prisma!.resumeBatch.updateMany({
          where: { id: leaseBatch.id, status: "QUEUED" },
          data: {
            status: "PROCESSING",
            workerId: "smoke-api-instance:claim-b",
            lockedAt: new Date(),
          },
        }),
      ]);
      expect(replicaA.count + replicaB.count).toBe(1);
      const staleWorkerId =
        replicaA.count === 1
          ? "smoke-api-instance:claim-a"
          : "smoke-api-instance:claim-b";
      await prisma!.resumeBatch.update({
        where: { id: leaseBatch.id },
        data: { status: "QUEUED", workerId: null, lockedAt: null },
      });
      await prisma!.batchFile.updateMany({
        where: { id: leaseFile.id },
        data: { workerId: null, status: "QUEUED" },
      });
      const reclaimed = await prisma!.resumeBatch.updateMany({
        where: { id: leaseBatch.id, status: "QUEUED" },
        data: {
          status: "PROCESSING",
          workerId: "smoke-api-instance:claim-c",
          lockedAt: new Date(),
        },
      });
      expect(reclaimed.count).toBe(1);
      const staleWrite = await prisma!.batchFile.updateMany({
        where: { id: leaseFile.id, workerId: staleWorkerId, status: "QUEUED" },
        data: { status: "PARSING" },
      });
      expect(staleWrite.count).toBe(0);
      const currentWrite = await prisma!.batchFile.updateMany({
        where: { id: leaseFile.id, status: "QUEUED", workerId: null },
        data: { status: "EXTRACTING", workerId: "smoke-api-instance:claim-c" },
      });
      expect(currentWrite.count).toBe(1);

      await mkdir(testUploadDir, { recursive: true });
      const fixturePath = path.join(
        testUploadDir,
        `resume-fixture-${randomUUID()}.pdf`,
      );
      await writeFile(fixturePath, createPdfResumeFixture());
      const upload = await request(app)
        .post("/api/v1/resumes/upload-batch")
        .set(auth)
        .field("jobId", jobId)
        .attach("files", fixturePath, { contentType: "application/pdf" });
      await rm(fixturePath, { force: true });
      expect(upload.status).toBe(202);
      const batchId = upload.body.id as string;
      expect(batchId).toEqual(expect.any(String));

      let batchStatus = "";
      let processedFiles = 0;
      for (let attempt = 0; attempt < 60; attempt += 1) {
        const batchResponse = await request(app)
          .get(`/api/v1/resumes/batches/${batchId}`)
          .set(auth);
        expect(batchResponse.status).toBe(200);
        batchStatus = batchResponse.body.status as string;
        processedFiles = batchResponse.body.processedFiles as number;
        if (["COMPLETED", "FAILED"].includes(batchStatus)) break;
        await new Promise((resolve) => setTimeout(resolve, 500));
      }
      expect(batchStatus).toBe("COMPLETED");
      expect(processedFiles).toBe(1);

      const candidateResponse = await request(app)
        .get(`/api/v1/candidates?page=1&pageSize=20&jobId=${jobId}`)
        .set(auth);
      expect(candidateResponse.status).toBe(200);
      const testCandidate = (
        candidateResponse.body.candidates as Array<{
          id: string;
          email: string | null;
        }>
      ).find((candidate) => candidate.email === "avery.stone@example.test");
      expect(testCandidate).toBeDefined();
      const candidateId = testCandidate!.id;

      const stage = await request(app)
        .patch(`/api/v1/candidates/${candidateId}/stage`)
        .set(auth)
        .send({
          stage: "SHORTLISTED",
          expectedStage: "APPLIED",
        });
      expect(stage.status).toBe(200);
      expect(stage.body.stage).toBe("SHORTLISTED");

      const toolCall = await request(app)
        .post("/api/v1/ai/tool-call")
        .set(auth)
        .send({
          tool: "create_job",
          args: {
            title: "AI Confirmation Smoke Job",
            description:
              "A test-only role used to verify confirmation-token handling.",
            status: "DRAFT",
          },
        });
      expect(toolCall.status).toBe(200);
      expect(toolCall.body.needConfirmation).toBe(true);
      const confirmationToken = toolCall.body.confirmationToken as string;
      expect(confirmationToken).toEqual(expect.any(String));

      const confirmation = await request(app)
        .post("/api/v1/ai/confirm")
        .set(auth)
        .send({ token: confirmationToken });
      expect(confirmation.status).toBe(200);
      expect(confirmation.body.ok).toBe(true);
      const replay = await request(app)
        .post("/api/v1/ai/confirm")
        .set(auth)
        .send({ token: confirmationToken });
      expect(replay.status).toBe(409);

      const analytics = await request(app).get("/api/v1/analytics").set(auth);
      expect(analytics.status).toBe(200);
      expect(analytics.body).toEqual(expect.any(Object));

      const me = await request(app).get("/api/v1/auth/me").set(auth);
      expect(me.status).toBe(200);
      expect(me.body.recruiter.id).toBe(recruiterId);
    }, 45_000);
  },
);
