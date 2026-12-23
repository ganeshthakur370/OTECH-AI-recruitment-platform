import { describe, expect, it } from "vitest";
import {
  extractFollowUpJobTitle,
  extractJobTitleFromTitleFollowUpHistory,
  filterJobDraftSourceMessages,
  extractJobTitle,
  inferJobDepartment,
  isJobCreationRequest,
  isJobDraftDetailsPrompt,
  isJobDraftControlReply,
  isJobTitlePrompt,
  isNoMoreJobDetails,
  isSimpleYes,
  normalizeCommonJobTitleTypos,
} from "./job-draft-context";

describe("job draft conversation context", () => {
  it("recognizes a job post request and extracts a typo-tolerant title", () => {
    const request = "create a job post for java full stackk dveloper";
    expect(isJobCreationRequest(request)).toBe(true);
    expect(extractJobTitle(request)).toBe("java full stackk dveloper");
    expect(normalizeCommonJobTitleTypos(extractJobTitle(request))).toBe(
      "Java Full Stack Developer",
    );
    expect(extractJobTitle("create a job post")).toBe("");
  });

  it("recognizes title follow-ups when the user initially omitted the role", () => {
    expect(isJobTitlePrompt("What job title should I create?")).toBe(true);
    expect(extractFollowUpJobTitle("Java Full Stack Developer")).toBe(
      "Java Full Stack Developer",
    );
    const history = [
      { role: "USER" as const, content: "create a job post" },
      {
        role: "ASSISTANT" as const,
        content: "What job title should I create?",
      },
      { role: "USER" as const, content: "Java Full Stack Developer" },
      {
        role: "ASSISTANT" as const,
        content: "Would you like to add anything else?",
      },
    ];
    expect(extractJobTitleFromTitleFollowUpHistory(history, 0)).toBe(
      "Java Full Stack Developer",
    );
  });

  it("recognizes the optional-details question and a no-details reply", () => {
    expect(
      isJobDraftDetailsPrompt("Would you like to add anything else?"),
    ).toBe(true);
    expect(isJobDraftDetailsPrompt("Anything more you want to add?")).toBe(
      true,
    );
    expect(isJobDraftDetailsPrompt("Anything else to include?")).toBe(true);
    expect(isNoMoreJobDetails("No, that is all")).toBe(true);
    expect(isNoMoreJobDetails("Use defaults")).toBe(true);
    expect(isNoMoreJobDetails("No thanks")).toBe(true);
    expect(isNoMoreJobDetails("Sure, generate it")).toBe(true);
    expect(isNoMoreJobDetails("Remote, 3-5 years, and Spring Boot")).toBe(
      false,
    );
    expect(isJobDraftControlReply("No, generate it")).toBe(true);
    expect(isJobDraftControlReply("Use defaults")).toBe(true);
    expect(isJobDraftControlReply("No thanks")).toBe(true);
    expect(isJobDraftControlReply("Sure, generate it")).toBe(true);
    expect(isJobDraftControlReply("Yes")).toBe(true);
    expect(isJobDraftControlReply("Remote, 3-5 years, and Spring Boot")).toBe(
      false,
    );
    expect(
      filterJobDraftSourceMessages([
        "create a job post for Java developer",
        "No, generate it",
      ]),
    ).toEqual(["create a job post for Java developer"]);
  });

  it("asks what details to add when the user answers yes without providing them", () => {
    expect(isSimpleYes("Yes")).toBe(true);
    expect(isSimpleYes("Yes, add Spring Boot")).toBe(false);
  });

  it("infers a safe department default from the role title", () => {
    expect(inferJobDepartment("Java Full Stack Developer")).toBe("Engineering");
    expect(inferJobDepartment("UX Designer")).toBe("Design");
    expect(inferJobDepartment("Technical Writer")).toBeUndefined();
  });
});
