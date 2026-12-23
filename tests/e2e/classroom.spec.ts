import { expect, test, type Page } from "@playwright/test";

/**
 * The whole loop on a real lab from the library: an instructor creates a course and publishes a lab, a student
 * joins with the course code, builds and attaches a table, submits and is graded, and the instructor grades the
 * written answer. The figures typed here are the ones a student reads off the table (Lab 4, questions 3 and 4).
 */
const PASSWORD = "correct horse battery";
const stamp = Date.now();
const LAB = "Crosstabs: who votes?";

const question = (page: Page, n: number) => page.getByRole("group", { name: `Question ${n}`, exact: true });
/** The progress line is rendered twice, once for each layout; only one is shown. */
const answered = (page: Page, n: number) => page.getByText(`${n} of 12 answered`).filter({ visible: true });

test("an instructor assigns a lab, a student completes it, and the grade reaches the gradebook", async ({ browser }) => {
  test.setTimeout(180_000);
  const instructor = await (await browser.newContext()).newPage();
  const student = await (await browser.newContext()).newPage();

  // The instructor creates an account and a course.
  await instructor.goto("/signup");
  await instructor.getByLabel("Full name").fill("Pat Instructor");
  await instructor.getByLabel("Email").fill(`pat.${stamp}@example.test`);
  await instructor.getByLabel("Password").fill(PASSWORD);
  await instructor.getByRole("button", { name: "Create instructor account" }).click();
  await instructor.getByRole("link", { name: "Create your first course" }).click();
  await instructor.getByLabel("Course title").fill("POLS 310: Political Analysis");
  await instructor.getByLabel("Term (optional)").fill("Fall 2027");
  await instructor.getByRole("button", { name: "Create course" }).click();
  await expect(instructor.getByText("No assignments yet")).toBeVisible();
  const courseUrl = instructor.url();
  const joinCode = ((await instructor.getByText(/^Join code/).textContent()) ?? "").replace("Join code", "").trim();
  expect(joinCode).toMatch(/^[A-Z0-9]{7}$/);

  // A lab from the library is added as a draft, then published.
  await instructor.getByRole("link", { name: "Browse the lab library" }).click();
  await instructor.getByRole("link", { name: LAB }).first().click();
  await expect(instructor.getByText("Answer key · instructors only").first()).toBeVisible();
  await instructor.getByRole("button", { name: "Add to course" }).click();
  await expect(instructor).toHaveURL(/\/assignments\/[0-9a-f-]+$/);
  const editorUrl = instructor.url();
  await instructor.goto(courseUrl);
  await expect(instructor.getByText("Students cannot see this yet")).toBeVisible();
  await instructor.getByRole("button", { name: `Publish ${LAB}` }).click();
  await expect(instructor.getByRole("status").filter({ hasText: "published" })).toBeVisible();

  // The student joins with the code and sees the lab.
  await student.goto(`/join/${joinCode}`);
  await expect(student.getByText("POLS 310: Political Analysis")).toBeVisible();
  await student.getByLabel("Full name").fill("Sam Student");
  await student.getByLabel("Email").fill(`sam.${stamp}@example.test`);
  await student.getByLabel("Password").fill(PASSWORD);
  await student.getByRole("button", { name: "Create account and join" }).click();
  await student.getByRole("link", { name: LAB }).first().click();
  await expect(answered(student, 0)).toBeVisible();

  // A multiple-choice answer, then a table built in the workspace and attached.
  await question(student, 1).getByRole("radio", { name: /^Voting is the dependent variable/ }).check();
  await question(student, 2).getByRole("button", { name: "Build this in the workspace" }).click();
  const workspace = student.getByRole("region", { name: "Workspace" });
  await workspace.getByRole("button", { name: "Choose Outcome" }).click();
  await student.getByRole("dialog").getByRole("option", { name: /^Voted in the November 2024 election/ }).click();
  await workspace.getByRole("button", { name: "Choose Groups to compare" }).click();
  await student.getByRole("dialog").getByRole("option", { name: /^Age group \(4 categories\)/ }).click();
  const voted = workspace.getByRole("table").getByRole("row", { name: /^Voted \d/ });
  await expect(voted).toContainText("61.9%");
  await expect(voted).toContainText("84.9%");
  // A new assignment hides the plain-English reading: the student gets the chart, the table and a note.
  await expect(workspace.getByText("Saying what this shows is your job here.")).toBeVisible();
  await expect(workspace.getByRole("heading", { name: "What this shows" })).toHaveCount(0);
  await expect(student.locator("[data-reading]")).toHaveCount(0);
  await workspace.getByRole("button", { name: "Attach to question 2" }).click();
  await expect(question(student, 2).getByText(/^Attached\./)).toBeVisible();

  // Two numbers read off that table, and a written answer.
  await question(student, 3).getByRole("textbox").fill("61.9");
  await question(student, 4).getByRole("textbox").fill("23.0");
  await question(student, 12).getByRole("textbox").fill("The longer people have lived at their address, the more likely they are to vote.");
  await expect(answered(student, 5)).toBeVisible();

  // Answers survive a reload before anything is submitted.
  await expect(student.getByText(/^Saved/)).toBeVisible();
  await student.reload();
  await expect(question(student, 3).getByRole("textbox")).toHaveValue("61.9");
  await expect(question(student, 2).getByText(/^Attached\./)).toBeVisible();

  // Submitting grades the automatic questions at once.
  await student.getByRole("button", { name: "Submit", exact: true }).click();
  await expect(student.getByRole("dialog")).toContainText("7 of 12 questions have no answer");
  await student.getByRole("dialog").getByRole("button", { name: "Submit anyway" }).click();
  await expect(student.getByText("8 / 26 points")).toBeVisible();
  await expect(student.getByText(/One written answer is waiting for your instructor/)).toBeVisible();
  await expect(question(student, 2)).toContainText("Correct");
  await expect(question(student, 2)).toContainText("3 / 3 points");
  // The attached analysis comes back as its table, still without the reading.
  await question(student, 2).getByRole("button", { name: "Show this analysis" }).click();
  await expect(question(student, 2).getByRole("table")).toBeVisible();
  await expect(student.locator("[data-reading]")).toHaveCount(0);

  // The instructor sees the submission and grades the written answer.
  await instructor.goto(courseUrl);
  await instructor.getByRole("link", { name: "1 to grade" }).click();
  await expect(instructor.getByRole("row", { name: /Sam Student/ })).toContainText("8 / 26");
  await instructor.getByRole("link", { name: "Grade Sam Student" }).click();
  // The instructor reads the same analysis with its reading.
  await expect(instructor.locator("[data-reading]")).toHaveCount(1);
  await instructor.getByLabel("Score out of 4").fill("3");
  await instructor.getByLabel("Comment for the student (optional)").fill("Good. Quote two percentages next time.");
  await instructor.getByRole("button", { name: /^Save and / }).click();
  await expect(instructor.getByText("Fully graded")).toBeVisible();

  // The gradebook and the student's page both show the new total.
  await instructor.goto(`${courseUrl}/gradebook`);
  await expect(instructor.getByRole("row", { name: /Sam Student/ })).toContainText("11");
  await student.reload();
  await expect(student.getByText("11 / 26 points")).toBeVisible();
  await expect(student.getByText("Good. Quote two percentages next time.")).toBeVisible();

  // The instructor turns the reading on, and the student gets it: on the results page and in the workspace.
  await instructor.goto(editorUrl);
  await instructor.getByRole("button", { name: /^Settings/ }).click();
  await expect(instructor.getByRole("button", { name: /^Settings/ })).toContainText("readings hidden");
  await instructor.getByRole("checkbox", { name: /^Show students the “What this shows” reading/ }).check();
  await instructor.getByRole("button", { name: "Save settings" }).click();
  await expect(instructor.getByText("Settings saved.")).toBeVisible();
  await expect(instructor.getByRole("button", { name: /^Settings/ })).toContainText("readings shown");
  await student.reload();
  await question(student, 2).getByRole("button", { name: "Show this analysis" }).click();
  await expect(student.locator("[data-reading]")).toHaveCount(1);
  await student.getByRole("button", { name: "Try again" }).first().click();
  await student.getByRole("button", { name: "View the analysis attached to question 2" }).click();
  await expect(student.getByRole("region", { name: "Workspace" }).getByRole("heading", { name: "What this shows" })).toBeVisible();
  await expect(student.getByText("Saying what this shows is your job here.")).toHaveCount(0);

  // A student cannot open the instructor's pages.
  await student.goto(courseUrl);
  await expect(student).not.toHaveURL(/\/instructor\//);
});

test("the demo course has the ten labs, a gradebook and a CSV export", async ({ page }) => {
  await page.goto("/login");
  await page.getByRole("button", { name: "Sign in as demo instructor" }).click();
  await page.getByRole("link", { name: /POLS 201/ }).first().click();
  await expect(page.getByRole("heading", { name: "Assignments" })).toBeVisible();
  await expect(page.getByRole("main").getByRole("list").first().getByRole("listitem")).toHaveCount(10);

  await page.getByRole("link", { name: "Gradebook" }).click();
  await expect(page.getByRole("row", { name: /Amara Okafor/ })).toBeVisible();
  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download CSV" }).click();
  expect((await download).suggestedFilename()).toMatch(/\.csv$/);
});
