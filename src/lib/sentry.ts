/// <reference types="vite/client" />
import * as Sentry from "@sentry/react";
import { scrubClientPii, scrubSentryEvent, scrubUnknownValue } from "./scrub";

let initialized = false;
let enabled = false;

export function initSentry(): boolean {
  if (initialized) return enabled;
  initialized = true;

  const dsn = import.meta.env.VITE_SENTRY_DSN;
  if (!dsn || typeof dsn !== "string" || !dsn.trim()) {
    enabled = false;
    return false;
  }

  Sentry.init({
    dsn: dsn.trim(),
    tracesSampleRate: 0.2,
    sendDefaultPii: false,
    beforeSend: scrubSentryEvent,
  });

  enabled = true;
  return true;
}

export function isSentryEnabled(): boolean {
  return enabled;
}

export function captureWindfallError(
  error: unknown,
  context?: Record<string, unknown>
): void {
  if (!initialized) {
    initSentry();
  }
  if (!enabled) return;

  const scrubbedContext = context
    ? (scrubUnknownValue(context) as Record<string, unknown>)
    : undefined;

  if (error instanceof Error) {
    const safeError = new Error(scrubClientPii(error.message));
    safeError.name = error.name;
    safeError.stack = error.stack ? scrubClientPii(error.stack) : undefined;
    Sentry.captureException(safeError, {
      extra: scrubbedContext,
    });
    return;
  }

  const safeMessage =
    typeof error === "string"
      ? scrubClientPii(error)
      : scrubClientPii(String(error));

  Sentry.captureException(new Error(safeMessage), {
    extra: scrubbedContext,
  });
}

if (typeof window !== "undefined") {
  initSentry();
}
