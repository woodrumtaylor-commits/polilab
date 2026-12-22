import "server-only";

/** Accounts created by scripts/seed.ts. The one-click sign-in on /login works only when DEMO_MODE=1. */
export const DEMO_EMAILS = {
  instructor: "demo.instructor@polilab.test",
  student: "demo.student@polilab.test",
} as const;

export const DEMO_PASSWORD = "polilab-demo";

export const isDemoMode = () => process.env.DEMO_MODE === "1";
