"use node";

import { Daytona } from "@daytona/sdk";

export interface DaytonaOcrResult {
  ok: boolean;
  used: boolean;
  fullText: string;
  engine?: string;
  ocrVersion?: string;
  avgConfidence?: number;
  elapsedMs?: number;
  lineCount?: number;
  error?: string;
}

const DEFAULT_SNAPSHOT = "windfall-ppocr-v2";

export async function runDaytonaOcr(
  imageBuffer: Buffer,
  mimeType = "image/png"
): Promise<DaytonaOcrResult> {
  const apiKey = process.env.DAYTONA_API_KEY;
  if (!apiKey) {
    return { ok: false, used: false, fullText: "", error: "DAYTONA_API_KEY not set" };
  }

  const snapshot = process.env.DAYTONA_OCR_SNAPSHOT || DEFAULT_SNAPSHOT;
  const ext = mimeType.includes("jpeg") || mimeType.includes("jpg")
    ? "jpg"
    : mimeType.includes("webp")
      ? "webp"
      : "png";
  const remotePath = `/tmp/bill.${ext}`;

  const daytona = new Daytona({ apiKey });
  let sandbox: Awaited<ReturnType<typeof daytona.v0.create>> | null = null;
  const startMs = Date.now();

  try {
    sandbox = await daytona.v0.create(
      {
        snapshot,
        ephemeral: true,
        autoStopInterval: 1,
      },
      { timeout: 35 }
    );

    await sandbox.fs.uploadFile(imageBuffer, remotePath, 20);
    const execRes = await sandbox.process.executeCommand(
      `python3 /opt/windfall_ocr.py ${remotePath}`,
      "/tmp",
      undefined,
      30
    );

    const rawOut = (execRes.result || "").trim();
    // RapidOCR or ONNX may log a warning line before our JSON object; parse the last JSON line.
    const jsonLine = rawOut
      .split("\n")
      .map((l) => l.trim())
      .reverse()
      .find((l) => l.startsWith("{") && l.endsWith("}"));

    if (!jsonLine) {
      return {
        ok: false,
        used: true,
        fullText: "",
        elapsedMs: Date.now() - startMs,
        error: "Daytona OCR returned non-JSON output",
      };
    }

    const parsed = JSON.parse(jsonLine) as {
      engine?: string;
      ocrVersion?: string;
      avgConfidence?: number;
      elapsedMs?: number;
      lineCount?: number;
      fullText?: string;
      error?: string;
    };

    const fullText = (parsed.fullText || "").trim();
    if (!fullText) {
      return {
        ok: false,
        used: true,
        fullText: "",
        engine: parsed.engine,
        ocrVersion: parsed.ocrVersion,
        elapsedMs: Date.now() - startMs,
        error: parsed.error || "Daytona OCR extracted no text",
      };
    }

    return {
      ok: true,
      used: true,
      fullText,
      engine: parsed.engine,
      ocrVersion: parsed.ocrVersion,
      avgConfidence: parsed.avgConfidence,
      elapsedMs: Date.now() - startMs,
      lineCount: parsed.lineCount,
    };
  } catch (err) {
    return {
      ok: false,
      used: Boolean(sandbox),
      fullText: "",
      elapsedMs: Date.now() - startMs,
      error: err instanceof Error ? err.message : "Daytona OCR failed",
    };
  } finally {
    if (sandbox) {
      await sandbox.delete().catch(() => {});
    }
    await daytona.close().catch(() => {});
  }
}
