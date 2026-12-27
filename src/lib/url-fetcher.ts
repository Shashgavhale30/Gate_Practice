import robotsParser from "robots-parser";
import * as cheerio from "cheerio";

const BOT_USER_AGENT = "GATEPracticePersonalStudyBot/1.0";

/**
 * Blocks private, loopback, link-local, and non-HTTP(S) URLs to prevent SSRF.
 */
export function isSafeExternalUrl(rawUrl: string): { ok: boolean; reason?: string; parsed?: URL } {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl);
  } catch {
    return { ok: false, reason: "Invalid URL format." };
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    return { ok: false, reason: "Only http:// and https:// URLs are allowed." };
  }

  const host = parsed.hostname.toLowerCase();
  if (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "::1" ||
    host === "0.0.0.0" ||
    host.endsWith(".local") ||
    host.endsWith(".internal")
  ) {
    return { ok: false, reason: "Local/internal addresses cannot be imported." };
  }

  // Block RFC1918 and link-local IPv4 ranges
  const ipv4 = host.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const [, aStr, bStr] = ipv4;
    const a = Number(aStr);
    const b = Number(bStr);
    if (
      a === 10 ||
      a === 127 ||
      (a === 169 && b === 254) ||
      (a === 172 && b >= 16 && b <= 31) ||
      (a === 192 && b === 168) ||
      a === 0
    ) {
      return { ok: false, reason: "Private network IP addresses cannot be imported." };
    }
  }

  return { ok: true, parsed };
}

/**
 * Checks robots.txt text against a target URL using standard robots-parser rules.
 */
export function isPathAllowedByRobots(robotsTxt: string, robotsUrl: string, targetUrl: string): boolean {
  const parser = robotsParser(robotsUrl, robotsTxt);
  const allowed = parser.isAllowed(targetUrl, BOT_USER_AGENT);
  // robots-parser returns undefined when no matching rule exists -> allowed by convention
  if (allowed === false) return false;
  const wildcardAllowed = parser.isAllowed(targetUrl, "*");
  if (wildcardAllowed === false) return false;
  return true;
}

export async function checkRobotsAllowed(targetUrl: string): Promise<{
  allowed: boolean;
  reason?: string;
}> {
  const safe = isSafeExternalUrl(targetUrl);
  if (!safe.ok || !safe.parsed) {
    return { allowed: false, reason: safe.reason ?? "Invalid URL" };
  }

  const robotsUrl = `${safe.parsed.origin}/robots.txt`;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const res = await fetch(robotsUrl, {
      headers: { "User-Agent": BOT_USER_AGENT },
      signal: controller.signal,
    });
    clearTimeout(timer);

    // 404 or 410 means no robots.txt restrictions published
    if (res.status === 404 || res.status === 410) {
      return { allowed: true };
    }
    if (!res.ok) {
      return {
        allowed: false,
        reason: `Could not verify robots.txt (HTTP ${res.status}). Aborting for safety.`,
      };
    }

    const txt = await res.text();
    const allowed = isPathAllowedByRobots(txt, robotsUrl, targetUrl);
    if (!allowed) {
      return {
        allowed: false,
        reason: "This URL is disallowed by the site's robots.txt policy.",
      };
    }
    return { allowed: true };
  } catch (err) {
    return {
      allowed: false,
      reason: `Failed to fetch robots.txt: ${err instanceof Error ? err.message : "Network error"}`,
    };
  }
}

export interface FetchedPageContent {
  title: string;
  text: string;
  htmlSnippet: string;
  robotsAllowed: boolean;
}

export async function fetchAllowedWebPage(targetUrl: string): Promise<FetchedPageContent> {
  const safety = isSafeExternalUrl(targetUrl);
  if (!safety.ok) {
    throw new Error(safety.reason ?? "Unsafe URL");
  }

  const robots = await checkRobotsAllowed(targetUrl);
  if (!robots.allowed) {
    throw new Error(robots.reason ?? "Blocked by robots.txt");
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 15000);
  const res = await fetch(targetUrl, {
    headers: {
      "User-Agent": BOT_USER_AGENT,
      Accept: "text/html,application/xhtml+xml,text/plain;q=0.9",
    },
    signal: controller.signal,
  });
  clearTimeout(timer);

  if (!res.ok) {
    throw new Error(`Failed to fetch URL (HTTP ${res.status})`);
  }

  const html = await res.text();
  const $ = cheerio.load(html);

  // Remove non-content noise
  $("script, style, nav, footer, header, aside, noscript, iframe, form, svg").remove();

  const title = $("title").text().trim() || targetUrl;
  const mainEl = $("main, article, [role='main'], .entry-content, .content").first();
  const container = mainEl.length > 0 ? mainEl : $("body");

  const htmlSnippet = (container.html() ?? "").replace(/\s+/g, " ").trim().slice(0, 120000);
  const text = container.text().replace(/\s+/g, " ").trim().slice(0, 120000);

  return {
    title,
    text,
    htmlSnippet,
    robotsAllowed: true,
  };
}
