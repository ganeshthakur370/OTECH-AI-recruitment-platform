import { prisma } from "../src/lib/prisma";
import { hashPassword } from "../src/lib/hash";

async function main() {
  const email = "demo@otech.com";
  const recruiter = await prisma.recruiter.upsert({
    where: { email },
    update: { isDemo: true },
    create: {
      email,
      passwordHash: await hashPassword("DemoPass123"),
      fullName: "Demo Recruiter",
      company: "Demo Corp",
      isDemo: true,
      profile: {
        create: {
          notificationPrefs: {
            general: true,
            interviews: true,
            resumeBatches: true,
            candidateStages: true,
          },
        },
      },
    },
  });

  const defaultWeights = await prisma.scoringProfile.findFirst({
    where: { recruiterId: recruiter.id, jobId: null },
  });
  if (!defaultWeights)
    await prisma.scoringProfile.create({ data: { recruiterId: recruiter.id } });

  const jobDefinitions = [
    {
      key: "frontend",
      title: "Senior Frontend Developer",
      skills: ["React", "TypeScript", "JavaScript"],
    },
    {
      key: "backend",
      title: "Backend Engineer",
      skills: ["Node.js", "Express.js", "PostgreSQL"],
    },
    {
      key: "product",
      title: "Product Manager",
      skills: ["Product Strategy", "Analytics", "Communication"],
    },
    {
      key: "design",
      title: "UX Designer",
      skills: ["Figma", "User Research", "Prototyping"],
    },
  ];
  const jobs = [];
  for (const definition of jobDefinitions) {
    let job = await prisma.job.findFirst({
      where: { recruiterId: recruiter.id, title: definition.title },
    });
    if (!job) {
      job = await prisma.job.create({
        data: {
          recruiterId: recruiter.id,
          title: definition.title,
          department:
            definition.key === "product"
              ? "Product"
              : definition.key === "design"
                ? "Design"
                : "Engineering",
          location: "Remote — India",
          employmentType: "FULL_TIME",
          experienceMin:
            definition.key === "frontend" || definition.key === "backend"
              ? 3
              : 2,
          experienceMax: 7,
          description: `Demo job record for ${definition.title}. The role works with a cross-functional team, owns delivery outcomes, documents technical or product decisions, and collaborates with stakeholders. Replace this demo description with the approved role brief before publishing.`,
          status: "ACTIVE",
          requirements: {
            create: {
              requiredSkills: definition.skills,
              preferredSkills: [],
              responsibilities: [
                "Deliver agreed role outcomes",
                "Collaborate with the team",
                "Document work and decisions",
              ],
            },
          },
        },
      });
    }
    jobs.push(job);
  }

  const demoCandidates = [
    {
      name: "Alice Johnson",
      email: "alice@example.com",
      stage: "SHORTLISTED" as const,
      job: jobs[0],
      skills: ["JavaScript", "React", "TypeScript"],
    },
    {
      name: "Bob Smith",
      email: "bob@example.com",
      stage: "UNDER_REVIEW" as const,
      job: jobs[0],
      skills: ["React", "CSS", "JavaScript"],
    },
    {
      name: "Carol Williams",
      email: "carol@example.com",
      stage: "APPLIED" as const,
      job: jobs[1],
      skills: ["Node.js", "Express.js", "PostgreSQL"],
    },
  ];
  for (const item of demoCandidates) {
    const candidate = await prisma.candidate.upsert({
      where: {
        recruiterId_email: { recruiterId: recruiter.id, email: item.email },
      },
      update: {},
      create: {
        recruiterId: recruiter.id,
        jobId: item.job.id,
        fullName: item.name,
        email: item.email,
        stage: item.stage,
        skills: { create: item.skills.map((name) => ({ name })) },
      },
    });
    const stageExists = await prisma.candidateStageHistory.findFirst({
      where: { candidateId: candidate.id },
    });
    if (!stageExists)
      await prisma.candidateStageHistory.create({
        data: {
          candidateId: candidate.id,
          fromStage: null,
          toStage: item.stage,
          changedById: recruiter.id,
          note: "Seeded demo record",
        },
      });
  }

  await prisma.notification.upsert({
    where: { id: "otech_demo_welcome_notification" },
    update: {},
    create: {
      id: "otech_demo_welcome_notification",
      recruiterId: recruiter.id,
      type: "INFO",
      title: "Demo workspace ready",
      body: "This account contains clearly marked sample jobs and candidates. Replace demo records with your own recruitment data.",
      link: "/jobs",
    },
  });
  console.log(
    `Demo workspace seeded for ${email}. Password: DemoPass123 (change it after first login).`,
  );
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
