import type { ErrorEvent } from "@sentry/react";

const EMAIL_PATTERN =
  /\b[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}\b/g;

// Matches common US and international phone formats with separators or leading +
const PHONE_PATTERN =
  /(?<!\d)(?:\+\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}(?!\d)/g;

// Matches account, card, routing, or member numbers with 8+ digits (optionally grouped by spaces or dashes)
const ACCOUNT_NUMBER_PATTERN =
  /(?<!\$)(?<!\d)(?:\d[\s-]?){7,}\d(?!\d)/g;

// Matches street addresses like "1234 Oak Ridge Ave" or "8801 N Lamar Blvd Apt 4B"
const STREET_ADDRESS_PATTERN =
  /\b\d{1,6}\s+(?:(?:N|S|E|W|NE|NW|SE|SW|North|South|East|West)\.?\s+)?[A-Za-z0-9][A-Za-z0-9'.-]{1,24}(?:\s+[A-Za-z0-9'.-]{1,24}){0,3}\s+(?:Street|St|Avenue|Ave|Road|Rd|Boulevard|Blvd|Drive|Dr|Lane|Ln|Court|Ct|Way|Parkway|Pkwy|Circle|Cir|Place|Pl|Terrace|Ter|Trail|Trl|Highway|Hwy)\.?(?:\s+(?:Apt|Unit|Suite|Ste|#)\s*[A-Za-z0-9-]+)?\b/gi;

const SENSITIVE_KEY_PATTERN =
  /(rawinput|transcript|billtext|ocrtext|imagedata|email|phone|street|address|account|card|ssn|token|cookie|authorization|password|secret)/i;

/**
 * Redacts personal details from plain text before it leaves the browser.
 */
export function scrubClientPii(text: string): string {
  if (!text) return text;

  return text
    .replace(EMAIL_PATTERN, "[REDACTED_EMAIL]")
    .replace(PHONE_PATTERN, "[REDACTED_PHONE]")
    .replace(STREET_ADDRESS_PATTERN, "[REDACTED_ADDRESS]")
    .replace(ACCOUNT_NUMBER_PATTERN, (match) => {
      const digitCount = match.replace(/\D/g, "").length;
      if (digitCount < 8) return match;
      return "[REDACTED_ACCOUNT]";
    });
}

export function scrubUnknownValue(
  value: unknown,
  depth = 0,
  seen = new WeakSet<object>()
): unknown {
  if (depth > 6) return "[TRUNCATED]";
  if (typeof value === "string") return scrubClientPii(value);
  if (
    value === null ||
    value === undefined ||
    typeof value === "number" ||
    typeof value === "boolean"
  ) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => scrubUnknownValue(item, depth + 1, seen));
  }

  if (typeof value === "object") {
    if (seen.has(value)) return "[CIRCULAR]";
    seen.add(value);

    const record = value as Record<string, unknown>;
    const cleaned: Record<string, unknown> = {};
    for (const [key, entry] of Object.entries(record)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        cleaned[key] = "[REDACTED]";
      } else {
        cleaned[key] = scrubUnknownValue(entry, depth + 1, seen);
      }
    }
    return cleaned;
  }

  return String(value);
}

/**
 * Sentry beforeSend hook that strips user bills, transcripts, and PII
 * from events before transmission.
 */
export function scrubSentryEvent(event: ErrorEvent): ErrorEvent {
  if (typeof event.message === "string") {
    event.message = scrubClientPii(event.message);
  }

  if (event.exception?.values) {
    event.exception.values = event.exception.values.map((ex) => ({
      ...ex,
      value: typeof ex.value === "string" ? scrubClientPii(ex.value) : ex.value,
      type: typeof ex.type === "string" ? scrubClientPii(ex.type) : ex.type,
    }));
  }

  if (event.breadcrumbs) {
    event.breadcrumbs = event.breadcrumbs.map((crumb) => ({
      ...crumb,
      message:
        typeof crumb.message === "string"
          ? scrubClientPii(crumb.message)
          : crumb.message,
      data: crumb.data
        ? (scrubUnknownValue(crumb.data) as Record<string, unknown>)
        : crumb.data,
    }));
  }

  if (event.extra) {
    event.extra = scrubUnknownValue(event.extra) as Record<string, unknown>;
  }

  if (event.contexts) {
    event.contexts = scrubUnknownValue(event.contexts) as ErrorEvent["contexts"];
  }

  if (event.tags) {
    const cleanTags: Record<string, string | number | boolean | bigint | symbol | null | undefined> = {};
    for (const [k, v] of Object.entries(event.tags)) {
      cleanTags[k] = typeof v === "string" ? scrubClientPii(v) : v;
    }
    event.tags = cleanTags;
  }

  if (event.request) {
    if (typeof event.request.url === "string") {
      event.request.url = scrubClientPii(event.request.url);
    }
    if (typeof event.request.query_string === "string") {
      event.request.query_string = scrubClientPii(event.request.query_string);
    }
    if (event.request.data !== undefined) {
      event.request.data = "[REDACTED]";
    }
    if (event.request.cookies) {
      event.request.cookies = {};
    }
    if (event.request.headers) {
      const cleanHeaders: Record<string, string> = {};
      for (const [hk, hv] of Object.entries(event.request.headers)) {
        if (/authorization|cookie/i.test(hk)) {
          cleanHeaders[hk] = "[REDACTED]";
        } else {
          cleanHeaders[hk] = scrubClientPii(hv);
        }
      }
      event.request.headers = cleanHeaders;
    }
  }

  if (event.user) {
    const { id } = event.user;
    event.user = id ? { id } : undefined;
  }

  return event;
}
