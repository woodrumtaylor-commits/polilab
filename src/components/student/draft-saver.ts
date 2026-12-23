import type { Answer, Answers } from "@/lib/assignments/types";
import type { ActionResult } from "@/lib/server/result";

/**
 * Keeps the answers of one attempt and saves them to the server in the background.
 *
 * Until the server has confirmed a change it also lives in this browser (localStorage), so a crash, a closed
 * tab or an expired session cannot lose it. It knows nothing about React: see use-draft.ts.
 */

export type SaveStatus =
  | "idle" // nothing changed yet
  | "pending" // changed, will be saved in a moment
  | "saving"
  | "slow" // a save has been running for a long time
  | "saved"
  | "offline" // the server could not be reached; retrying
  | "refused"; // the server said no; `error` says why

export interface DraftSnapshot {
  answers: Answers;
  status: SaveStatus;
  /** Server time of the last confirmed save (ISO). */
  savedAt: string | null;
  error: string | null;
  /** True after bringing back answers from this browser that the server never received. */
  recovered: boolean;
  /** Goes up when all answers are replaced at once, so inputs know to start over. */
  epoch: number;
}

interface Copy {
  answers: Answers;
  /** When it was changed, by this computer's clock. */
  at: number;
  /** The server save these answers were based on. */
  base: string | null;
  unsaved: boolean;
}

export interface DraftSaverOptions {
  /** Unique per user, assignment and attempt. */
  key: string;
  answers: Answers;
  savedAt: string | null;
  save: (answers: Answers) => Promise<ActionResult<{ savedAt: string }>>;
  storage?: Pick<Storage, "getItem" | "setItem" | "removeItem"> | null;
}

export const SAVE_DELAY = 1200;
const SLOW_AFTER = 10_000;
const RETRY_DELAYS = [2_000, 5_000, 10_000, 20_000, 30_000];
const REFUSED_RETRY = 30_000;

/** Latest answers per attempt in this tab. Back/Forward can bring back a page rendered before the last save. */
const latest = new Map<string, Copy>();

export class DraftSaver {
  private snapshot: DraftSnapshot;
  private listeners = new Set<() => void>();
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | null = null;
  private revision = 0;
  private savedRevision = 0;
  private failures = 0;
  private paused = false;
  private finished = false;

  constructor(private options: DraftSaverOptions) {
    this.snapshot = {
      answers: options.answers,
      status: options.savedAt ? "saved" : "idle",
      savedAt: options.savedAt,
      error: null,
      recovered: false,
      epoch: 0,
    };
  }

  getSnapshot = () => this.snapshot;

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => void this.listeners.delete(listener);
  };

  get hasUnsaved() {
    return !this.finished && this.revision !== this.savedRevision;
  }

  /** Call once the page is live in the browser: brings back anything newer than what the server sent. */
  start() {
    const copy = latest.get(this.options.key) ?? this.readBackup();
    if (!copy || this.hasUnsaved) return;
    const { savedAt } = this.snapshot;
    const newer = savedAt === null || copy.base === savedAt || copy.at > Date.parse(savedAt);
    if (!newer || JSON.stringify(copy.answers) === JSON.stringify(this.snapshot.answers)) return;
    const fromThisTab = latest.has(this.options.key);
    this.update({ answers: copy.answers, epoch: this.snapshot.epoch + 1, recovered: copy.unsaved && !fromThisTab });
    if (copy.unsaved) {
      this.revision++;
      this.schedule(0);
    } else {
      this.update({ savedAt: copy.base, status: "saved" });
    }
  }

  /** Call when the screen goes away. Sends whatever is still unsaved. */
  stop() {
    clearTimeout(this.timer);
    if (this.hasUnsaved) void this.flush();
  }

  change(questionId: string, answer: Answer) {
    if (this.finished) return;
    if (JSON.stringify(this.snapshot.answers[questionId]) === JSON.stringify(answer)) return;
    this.revision++;
    const answers = { ...this.snapshot.answers, [questionId]: answer };
    const failing = this.snapshot.status === "offline" || this.snapshot.status === "refused";
    this.update({ answers, status: failing || this.running ? this.snapshot.status : "pending" });
    this.remember(true);
    this.schedule(SAVE_DELAY);
  }

  /** Saves now if anything is unsaved. */
  flush(): Promise<void> {
    clearTimeout(this.timer);
    if (this.paused || !this.hasUnsaved) return Promise.resolve();
    // The save that is running picks up later changes when it ends.
    return this.running ?? (this.running = this.run());
  }

  /** Stops saving and waits for a save that is already on its way (but not forever). */
  async pause() {
    this.paused = true;
    clearTimeout(this.timer);
    if (this.running) await Promise.race([this.running, new Promise((resolve) => setTimeout(resolve, SLOW_AFTER))]);
  }

  resume() {
    this.paused = false;
    if (this.hasUnsaved) this.schedule(0);
  }

  /** The attempt has been submitted: nothing here is needed any more. */
  finish() {
    this.finished = true;
    clearTimeout(this.timer);
    latest.delete(this.options.key);
    this.storage((storage) => storage.removeItem(this.options.key));
  }

  private async run() {
    const revision = this.revision;
    this.update({ status: "saving" });
    const slow = setTimeout(() => this.update({ status: "slow" }), SLOW_AFTER);
    let result: ActionResult<{ savedAt: string }> | null;
    try {
      result = await this.options.save(this.snapshot.answers);
    } catch {
      result = null;
    }
    clearTimeout(slow);
    this.running = null;
    if (this.finished) return;

    if (result?.ok) {
      this.failures = 0;
      this.savedRevision = revision;
      this.update({ status: this.hasUnsaved ? "pending" : "saved", savedAt: result.savedAt, error: null });
      this.remember(this.hasUnsaved);
      if (this.hasUnsaved) this.schedule(SAVE_DELAY);
    } else {
      this.update(result ? { status: "refused", error: result.error } : { status: "offline", error: null });
      this.schedule(result ? REFUSED_RETRY : RETRY_DELAYS[Math.min(this.failures++, RETRY_DELAYS.length - 1)]);
    }
  }

  private schedule(delay: number) {
    clearTimeout(this.timer);
    if (this.paused || this.finished) return;
    this.timer = setTimeout(() => void this.flush(), delay);
  }

  private update(change: Partial<DraftSnapshot>) {
    this.snapshot = { ...this.snapshot, ...change };
    for (const listener of this.listeners) listener();
  }

  private remember(unsaved: boolean) {
    const copy: Copy = { answers: this.snapshot.answers, at: Date.now(), base: this.snapshot.savedAt, unsaved };
    latest.set(this.options.key, copy);
    this.storage((storage) => (unsaved ? storage.setItem(this.options.key, JSON.stringify(copy)) : storage.removeItem(this.options.key)));
  }

  private readBackup(): Copy | null {
    return this.storage((storage) => {
      const copy = JSON.parse(storage.getItem(this.options.key) ?? "null") as Copy | null;
      return copy && typeof copy.answers === "object" && copy.answers !== null && typeof copy.at === "number" ? copy : null;
    });
  }

  /** Browser storage can be full or switched off. The backup is an extra, so that must never get in the way. */
  private storage<T>(action: (storage: NonNullable<DraftSaverOptions["storage"]>) => T): T | null {
    try {
      return this.options.storage ? action(this.options.storage) : null;
    } catch {
      return null;
    }
  }
}

/** Forgets what this tab remembers. For tests. */
export const forgetLatest = () => latest.clear();
