import { beforeEach, expect, test, vi } from "vitest";
import { chiffrer, dechiffrer } from "./session";

beforeEach(() => vi.stubEnv("SESSION_SECRET", "secret-de-test-".repeat(3)));

test("le jeton chiffré est illisible puis restitué", () => {
  const cookie = chiffrer("jeton-factice");
  expect(Buffer.from(cookie, "base64url").toString()).not.toContain("jeton-factice");
  expect(dechiffrer(cookie)).toBe("jeton-factice");
});

test("un cookie altéré ou tronqué est refusé", () => {
  const octets = Buffer.from(chiffrer("jeton-factice"), "base64url");
  octets[octets.length - 1]! ^= 1;
  expect(dechiffrer(octets.toString("base64url"))).toBeNull();
  expect(dechiffrer("abc")).toBeNull();
});

test("un secret trop court est une erreur de configuration", () => {
  vi.stubEnv("SESSION_SECRET", "court");
  expect(() => chiffrer("x")).toThrow(/32 caractères/);
});
