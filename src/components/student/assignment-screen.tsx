"use client";

import { useState } from "react";
import type { StudentAssignmentView } from "@/lib/server/student";
import { ClosedScreen, ResultsScreen } from "./results-screen";
import { WorkScreen } from "./work-screen";

/** The assignment page: working on an attempt, or looking at results. */
export function AssignmentScreen({ initialView, userId, startAgain }: { initialView: StudentAssignmentView; userId: string; startAgain: boolean }) {
  // Submitting returns a newer view than the one the page was rendered with.
  const [view, setView] = useState(initialView);
  const last = view.attempts.at(-1);
  const [working, setWorking] = useState(!last || view.draft !== null || startAgain);
  const [started, setStarted] = useState(view.draft !== null);
  const [shownAttempt, setShownAttempt] = useState<number | null>(null);
  const [justSubmitted, setJustSubmitted] = useState(false);

  if (view.blocked === null && working) {
    return (
      <WorkScreen
        key={view.currentAttempt}
        view={view}
        userId={userId}
        answers={view.draft?.answers ?? last?.answers ?? {}}
        previous={last}
        onSubmitted={(next) => {
          setView(next);
          setWorking(false);
          setStarted(false);
          setJustSubmitted(true);
          setShownAttempt(next.attempts.at(-1)?.attempt ?? null);
          // A reload should show the result, not start yet another attempt (see ?again=1).
          window.history.replaceState(null, "", window.location.pathname);
        }}
        onShowResults={
          last
            ? () => {
                setWorking(false);
                setStarted(true);
                setJustSubmitted(false);
                window.scrollTo(0, 0);
              }
            : undefined
        }
      />
    );
  }

  const shown = view.attempts.find((item) => item.attempt === (shownAttempt ?? view.bestAttempt)) ?? last;
  if (!shown) return <ClosedScreen view={view} />;
  return (
    <ResultsScreen
      view={view}
      shown={shown}
      onShow={(attempt) => {
        setShownAttempt(attempt);
        setJustSubmitted(false);
      }}
      onWork={() => {
        setWorking(true);
        window.scrollTo(0, 0);
      }}
      hasDraft={started}
      justSubmitted={justSubmitted}
    />
  );
}
