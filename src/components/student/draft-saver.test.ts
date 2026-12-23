import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Answers } from "@/lib/assignments/types";
import { DraftSaver, forgetLatest, SAVE_DELAY } from "./draft-saver";

const text = (value: string) => ({ type: "text" as const, text: value });

function memoryStorage() {
  const items = new Map<string, string>();
  return {
    items,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

function setup(over: { answers?: Answers; savedAt?: string | null; storage?: ReturnType<typeof memoryStorage> } = {}) {
  const storage = over.storage ?? memoryStorage();
  const save = vi.fn(async (answers: Answers) => ({ ok: true as const, savedAt: new Date().toISOString(), answers }));
  const saver = new DraftSaver({ key: "k", answers: over.answers ?? {}, savedAt: over.savedAt ?? null, save, storage });
  return { saver, save, storage };
}

beforeEach(() => {
  vi.useFakeTimers({ now: new Date("2027-02-01T10:00:00Z") });
  forgetLatest();
});
afterEach(() => vi.useRealTimers());

describe("DraftSaver", () => {
  it("waits for a pause in typing, then sends all answers once", async () => {
    const { saver, save, storage } = setup({ answers: { b: text("old") } });
    saver.change("a", text("h"));
    await vi.advanceTimersByTimeAsync(SAVE_DELAY - 100);
    saver.change("a", text("hi"));
    expect(saver.getSnapshot().status).toBe("pending");
    expect(storage.items.size).toBe(1);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(save).toHaveBeenCalledTimes(1);
    expect(save).toHaveBeenCalledWith({ a: text("hi"), b: text("old") });
    expect(saver.getSnapshot().status).toBe("saved");
    expect(saver.hasUnsaved).toBe(false);
    expect(storage.items.size).toBe(0);
  });

  it("saves again when something changed during a save, one save at a time", async () => {
    const { saver, save } = setup();
    let finish = () => {};
    save.mockImplementationOnce((answers) => new Promise((resolve) => (finish = () => resolve({ ok: true, savedAt: "2027-02-01T10:00:01Z", answers }))));
    saver.change("a", text("1"));
    void saver.flush();
    saver.change("a", text("2"));
    await vi.advanceTimersByTimeAsync(SAVE_DELAY * 2);
    expect(save).toHaveBeenCalledTimes(1);
    finish();
    await vi.advanceTimersByTimeAsync(0);
    expect(saver.hasUnsaved).toBe(true);
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(save).toHaveBeenLastCalledWith({ a: text("2") });
    expect(saver.getSnapshot().status).toBe("saved");
  });

  it("keeps trying when the server cannot be reached", async () => {
    const { saver, save, storage } = setup();
    save.mockRejectedValueOnce(new Error("offline")).mockRejectedValueOnce(new Error("offline"));
    saver.change("a", text("1"));
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(saver.getSnapshot().status).toBe("offline");
    expect(storage.items.size).toBe(1);
    await vi.advanceTimersByTimeAsync(10_000);
    expect(save).toHaveBeenCalledTimes(3);
    expect(saver.getSnapshot().status).toBe("saved");
  });

  it("shows why the server refused", async () => {
    const { saver, save } = setup();
    save.mockResolvedValueOnce({ ok: false, error: "You have been signed out." } as never);
    saver.change("a", text("1"));
    await vi.advanceTimersByTimeAsync(SAVE_DELAY);
    expect(saver.getSnapshot()).toMatchObject({ status: "refused", error: "You have been signed out." });
    expect(saver.hasUnsaved).toBe(true);
    await saver.flush();
    expect(saver.getSnapshot()).toMatchObject({ status: "saved", error: null });
  });

  it("does not save while paused for submitting, and forgets everything once submitted", async () => {
    const { saver, save, storage } = setup();
    saver.change("a", text("1"));
    await saver.pause();
    await vi.advanceTimersByTimeAsync(60_000);
    expect(save).not.toHaveBeenCalled();
    saver.finish();
    saver.stop();
    expect(save).not.toHaveBeenCalled();
    expect(storage.items.size).toBe(0);
  });

  it("picks up saving again when submitting fails", async () => {
    const { saver, save } = setup();
    saver.change("a", text("1"));
    await saver.pause();
    saver.resume();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("brings back unsaved answers after a crash", async () => {
    const first = setup();
    first.saver.change("a", text("typed just before the crash"));
    forgetLatest(); // a new tab
    const second = setup({ storage: first.storage });
    second.saver.start();
    expect(second.saver.getSnapshot()).toMatchObject({ answers: { a: text("typed just before the crash") }, recovered: true });
    await vi.advanceTimersByTimeAsync(0);
    expect(second.save).toHaveBeenCalledTimes(1);
  });

  it("prefers the server when it has something newer than the backup", () => {
    const first = setup();
    first.saver.change("a", text("older"));
    forgetLatest();
    const second = setup({ storage: first.storage, answers: { a: text("newer") }, savedAt: "2027-02-01T11:00:00Z" });
    second.saver.start();
    expect(second.saver.getSnapshot().answers).toEqual({ a: text("newer") });
  });

  it("uses this tab's last save when Back shows an outdated page", async () => {
    const first = setup();
    first.saver.change("a", text("saved later"));
    await first.saver.flush();
    first.saver.stop();
    const second = setup({ savedAt: "2027-02-01T09:00:00Z", answers: { a: text("outdated") } });
    second.saver.start();
    expect(second.saver.getSnapshot()).toMatchObject({ answers: { a: text("saved later") }, status: "saved", recovered: false });
    expect(second.saver.hasUnsaved).toBe(false);
  });

  it("sends unsaved answers when the student leaves the screen", async () => {
    const { saver, save } = setup();
    saver.change("a", text("1"));
    saver.stop();
    await vi.advanceTimersByTimeAsync(0);
    expect(save).toHaveBeenCalledTimes(1);
  });
});
