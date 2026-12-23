import { requireInstructor } from "@/lib/auth";
import { getDb } from "@/lib/db/client";
import { AppError } from "@/lib/server/errors";
import { getCourseOverview } from "@/lib/server/courses";
import { getGradebookCsv } from "@/lib/server/grading";

/** The gradebook as a CSV file, for the course's instructor. */
export async function GET(_request: Request, { params }: { params: Promise<{ courseId: string }> }) {
  const user = await requireInstructor();
  const { courseId } = await params;
  const db = await getDb();
  try {
    const [{ course }, csv] = await Promise.all([getCourseOverview(db, user, courseId), getGradebookCsv(db, user, courseId)]);
    return new Response(`\uFEFF${csv}`, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName(course.title)}"`,
        "Cache-Control": "private, no-store",
      },
    });
  } catch (error) {
    if (error instanceof AppError && error.code === "not_found") return new Response("Not found", { status: 404 });
    throw error;
  }
}

/** "POLS 201: Research Methods" becomes "pols-201-research-methods-gradebook.csv". Plain ASCII, safe in a header. */
function fileName(title: string): string {
  const slug = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .slice(0, 60)
    .replace(/^-+|-+$/g, "");
  return `${slug || "course"}-gradebook.csv`;
}
