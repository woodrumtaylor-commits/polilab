import { describe, expect, it } from "vitest";
import { databaseSettings, hasUsableDatabase, isHostedDatabase } from "./client";

describe("database settings", () => {
  it("default to a local file", () => {
    expect(databaseSettings({})).toEqual({ url: "file:./.data/polilab.db", authToken: undefined });
    expect(isHostedDatabase({})).toBe(false);
  });

  it("read DATABASE_URL and DATABASE_AUTH_TOKEN", () => {
    const env = { DATABASE_URL: "libsql://a.example.io", DATABASE_AUTH_TOKEN: "secret" };
    expect(databaseSettings(env)).toEqual({ url: "libsql://a.example.io", authToken: "secret" });
    expect(isHostedDatabase(env)).toBe(true);
  });

  it("accept the names the Turso integration for Vercel sets", () => {
    const env = { TURSO_DATABASE_URL: "libsql://b.example.io", TURSO_AUTH_TOKEN: "token" };
    expect(databaseSettings(env)).toEqual({ url: "libsql://b.example.io", authToken: "token" });
  });

  it("prefer DATABASE_URL, and treat an empty value as not set", () => {
    expect(databaseSettings({ DATABASE_URL: "libsql://a.example.io", TURSO_DATABASE_URL: "libsql://b.example.io" }).url).toBe("libsql://a.example.io");
    expect(databaseSettings({ DATABASE_URL: "", TURSO_DATABASE_URL: "libsql://b.example.io", DATABASE_AUTH_TOKEN: "" })).toEqual({
      url: "libsql://b.example.io",
      authToken: undefined,
    });
  });
});

describe("hasUsableDatabase", () => {
  it("is true wherever a local file can be written", () => {
    expect(hasUsableDatabase({})).toBe(true);
    expect(hasUsableDatabase({ DATABASE_URL: "file:./x.db" })).toBe(true);
  });

  it("is false on Vercel until a hosted database is connected", () => {
    expect(hasUsableDatabase({ VERCEL: "1" })).toBe(false);
    expect(hasUsableDatabase({ VERCEL: "1", DATABASE_URL: "file:./x.db" })).toBe(false);
    expect(hasUsableDatabase({ VERCEL: "1", TURSO_DATABASE_URL: "libsql://b.example.io" })).toBe(true);
  });
});
