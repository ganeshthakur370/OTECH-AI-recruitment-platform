import { describe, expect, it } from "vitest";
import { hashRefreshToken } from "../../lib/jwt";
import { hashPassword, verifyPassword } from "../../lib/hash";
import { registerSchema } from "./schema";

describe("registration validation", () => {
  const baseRegistration = {
    fullName: "Test Recruiter",
    email: "test@example.test",
    company: "Test",
    password: "Password123",
  };

  it("accepts passwords that meet the signup form requirements", () => {
    expect(registerSchema.safeParse(baseRegistration).success).toBe(true);
  });

  it.each(["password123", "PASSWORD123", "PasswordOnly", "short"])(
    "rejects password %j with a field-level validation issue",
    (password) => {
      const result = registerSchema.safeParse({
        ...baseRegistration,
        password,
      });
      expect(result.success).toBe(false);
      if (!result.success)
        expect(
          result.error.issues.some((issue) => issue.path[0] === "password"),
        ).toBe(true);
    },
  );
});

describe("password security", () => {
  it("hashes with bcrypt cost 12 and verifies without storing plaintext", async () => {
    const hash = await hashPassword("DemoPass123");
    expect(hash).toMatch(/^\$2[aby]\$12\$/);
    expect(hash).not.toContain("DemoPass123");
    await expect(verifyPassword("DemoPass123", hash)).resolves.toBe(true);
    await expect(verifyPassword("incorrect", hash)).resolves.toBe(false);
  });
});

describe("refresh token hashing contract", () => {
  it("stores only a SHA-256 digest representation", () => {
    const token = "a".repeat(96);
    const digest = hashRefreshToken(token);
    expect(digest).toHaveLength(64);
    expect(digest).not.toBe(token);
  });
});
