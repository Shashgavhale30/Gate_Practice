import { describe, it, expect } from "vitest";
import { isPathAllowedByRobots, isSafeExternalUrl } from "../src/lib/url-fetcher";

describe("URL import SSRF guard", () => {
  it("blocks localhost, private IPs, and non-HTTP schemes", () => {
    expect(isSafeExternalUrl("http://localhost:3000/test").ok).toBe(false);
    expect(isSafeExternalUrl("http://127.0.0.1/admin").ok).toBe(false);
    expect(isSafeExternalUrl("http://192.168.1.10/paper").ok).toBe(false);
    expect(isSafeExternalUrl("http://10.0.0.1/secret").ok).toBe(false);
    expect(isSafeExternalUrl("file:///etc/passwd").ok).toBe(false);
  });

  it("allows valid public HTTP(S) URLs", () => {
    expect(isSafeExternalUrl("https://example.org/gate-notes").ok).toBe(true);
  });
});

describe("robots.txt compliance check", () => {
  const robotsTxt = `
User-agent: *
Disallow: /private/
Allow: /public/
`;

  it("allows permitted paths and blocks disallowed paths", () => {
    expect(
      isPathAllowedByRobots(robotsTxt, "https://example.org/robots.txt", "https://example.org/public/page")
    ).toBe(true);
    expect(
      isPathAllowedByRobots(robotsTxt, "https://example.org/robots.txt", "https://example.org/private/key")
    ).toBe(false);
  });
});
