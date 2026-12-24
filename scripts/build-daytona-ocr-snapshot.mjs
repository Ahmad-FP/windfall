#!/usr/bin/env node
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Daytona } from "@daytona/sdk";
import { Image } from "@daytona/sdk/v0";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function loadEnvLocal() {
  const envPath = path.join(rootDir, ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split("\n")) {
    const idx = line.indexOf("=");
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    if (k && !process.env[k]) process.env[k] = v;
  }
}

loadEnvLocal();

const SNAPSHOT_NAME = process.env.DAYTONA_OCR_SNAPSHOT || "windfall-ppocr-v2";
const apiKey = process.env.DAYTONA_API_KEY;
if (!apiKey) {
  console.error("Missing DAYTONA_API_KEY in env or .env.local");
  process.exit(1);
}

const daytona = new Daytona({ apiKey });

async function main() {
  // Check if snapshot already exists; recreate only if --rebuild is passed.
  const rebuild = process.argv.includes("--rebuild");
  try {
    const existing = await daytona.v0.snapshot.get(SNAPSHOT_NAME);
    if (existing && !rebuild) {
      console.log(`Snapshot ${SNAPSHOT_NAME} already exists (state: ${existing.state}). Pass --rebuild to recreate.`);
      return;
    }
    if (existing && rebuild) {
      console.log(`Deleting existing snapshot ${SNAPSHOT_NAME}...`);
      await daytona.v0.snapshot.delete(SNAPSHOT_NAME);
    }
  } catch {
    // Snapshot does not exist yet.
  }

  const ocrScriptPath = path.join(rootDir, "scripts", "daytona_ocr.py");
  const image = Image.debianSlim("3.12")
    .runCommands(
      "apt-get update && apt-get install -y --no-install-recommends libgl1 libglib2.0-0 libgomp1 && rm -rf /var/lib/apt/lists/*"
    )
    .pipInstall(["rapidocr", "onnxruntime", "pillow"])
    .addLocalFile(ocrScriptPath, "/opt/windfall_ocr.py")
    .runCommands("chmod +x /opt/windfall_ocr.py && python3 /opt/windfall_ocr.py --warmup")
    .workdir("/tmp");

  console.log(`Building Daytona snapshot ${SNAPSHOT_NAME} with latest RapidOCR + PP-OCR ONNX models...`);
  const created = await daytona.v0.snapshot.create(
    {
      name: SNAPSHOT_NAME,
      image,
      resources: { cpu: 2, memory: 2, disk: 5 },
    },
    {
      onLogs: (chunk) => {
        if (chunk.trim()) console.log("[build]", chunk);
      },
      timeout: 600,
    }
  );

  console.log("Snapshot ready:", created.name, "state:", created.state);
}

main()
  .catch((err) => {
    console.error("Snapshot build failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await daytona.close();
  });
