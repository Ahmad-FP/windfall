export interface TregPlace {
  name: string;
  address?: string;
  category?: string;
  rating?: number;
  reviewCount?: number;
  lat?: number;
  lng?: number;
  phone?: string;
  website?: string;
  mapsUrl?: string;
  placeId?: string;
}

export interface FirecrawlSearchResult {
  url: string;
  title: string;
  description: string;
  markdown: string;
}

const GEMINI_MODELS = [
  "gemini-3.5-flash-lite",
  "gemini-3-flash-preview",
  "gemini-3.5-flash",
];

function stripCodeFence(raw: string): string {
  const trimmed = raw.trim();
  if (trimmed.startsWith("```")) {
    return trimmed
      .replace(/^```(?:json)?\s*/i, "")
      .replace(/\s*```$/, "")
      .trim();
  }
  return trimmed;
}

export async function callGeminiJson<T>(args: {
  prompt: string;
  imageBase64?: string;
  imageMimeType?: string;
}): Promise<{ data: T; model: string }> {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured.");
  }

  const parts: Array<Record<string, unknown>> = [{ text: args.prompt }];
  if (args.imageBase64 && args.imageMimeType) {
    parts.push({
      inlineData: {
        mimeType: args.imageMimeType,
        data: args.imageBase64,
      },
    });
  }

  const modelOrder = args.imageBase64
    ? ["gemini-3.5-flash-lite", "gemini-3-flash-preview", "gemini-3.5-flash"]
    : GEMINI_MODELS;

  let lastError = "No Gemini model succeeded.";
  for (const model of modelOrder) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 22000);
    try {
      const res = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts }],
            generationConfig: {
              responseMimeType: "application/json",
              temperature: 0.1,
            },
          }),
          signal: controller.signal,
        }
      );

      if (!res.ok) {
        lastError = `${model} returned HTTP ${res.status}`;
        continue;
      }

      const json = (await res.json()) as {
        candidates?: Array<{
          content?: { parts?: Array<{ text?: string }> };
        }>;
      };
      const text = json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim();
      if (!text) {
        lastError = `${model} returned empty output`;
        continue;
      }
      const parsed = JSON.parse(stripCodeFence(text)) as T;
      return { data: parsed, model };
    } catch (err) {
      lastError = `${model} failed: ${err instanceof Error ? err.message : "unknown"}`;
    } finally {
      clearTimeout(timer);
    }
  }

  throw new Error(`Model extraction failed (${lastError}).`);
}

export async function searchTregMaps(args: {
  query: string;
  limit?: number;
}): Promise<{ places: TregPlace[]; used: boolean; costMicro?: number }> {
  const token = process.env.TREG_TOKEN;
  if (!token) {
    return { places: [], used: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    const res = await fetch("https://treg.to/call/treg.google.serp.maps:flash", {
      method: "POST",
      headers: {
        "X-Treg-Token": token,
        "X-Treg-Route-Max-Cost": "0.01",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        q: args.query,
        limit: Math.min(8, Math.max(1, args.limit ?? 6)),
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { places: [], used: false };
    }

    const payload = (await res.json()) as {
      output?: { places?: Array<Record<string, unknown>> };
      _treg?: { charged_micro?: number };
    };

    const rawPlaces = payload.output?.places ?? [];
    const places: TregPlace[] = [];
    for (const p of rawPlaces) {
      const name = typeof p.name === "string" ? p.name.trim() : "";
      if (!name) continue;
      places.push({
        name,
        address: typeof p.address === "string" ? p.address : undefined,
        category: typeof p.category === "string" ? p.category : undefined,
        rating: typeof p.rating === "number" ? p.rating : undefined,
        reviewCount:
          typeof p.review_count === "number"
            ? p.review_count
            : typeof p.reviews === "number"
              ? p.reviews
              : undefined,
        lat: typeof p.latitude === "number" ? p.latitude : undefined,
        lng: typeof p.longitude === "number" ? p.longitude : undefined,
        phone: typeof p.phone === "string" ? p.phone : undefined,
        website: typeof p.website === "string" ? p.website : undefined,
        mapsUrl: typeof p.url === "string" ? p.url : undefined,
        placeId: typeof p.place_id === "string" ? p.place_id : undefined,
      });
    }

    return {
      places,
      used: places.length > 0,
      costMicro: payload._treg?.charged_micro,
    };
  } catch {
    return { places: [], used: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function searchFirecrawl(args: {
  query: string;
  limit?: number;
}): Promise<{ results: FirecrawlSearchResult[]; used: boolean }> {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) {
    return { results: [], used: false };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 18000);
  try {
    const res = await fetch("https://api.firecrawl.dev/v2/search", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        query: args.query,
        limit: Math.min(6, Math.max(1, args.limit ?? 5)),
        scrapeOptions: {
          formats: ["markdown"],
          onlyMainContent: true,
        },
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { results: [], used: false };
    }

    const json = (await res.json()) as {
      success?: boolean;
      data?: { web?: Array<Record<string, unknown>> } | Array<Record<string, unknown>>;
    };
    const items = Array.isArray(json.data)
      ? json.data
      : Array.isArray(json.data?.web)
        ? json.data.web
        : [];

    const results: FirecrawlSearchResult[] = [];
    for (const item of items) {
      const url = typeof item.url === "string" ? item.url : "";
      if (!url) continue;
      results.push({
        url,
        title: typeof item.title === "string" ? item.title : url,
        description: typeof item.description === "string" ? item.description : "",
        markdown:
          typeof item.markdown === "string"
            ? item.markdown.slice(0, 14000)
            : typeof item.description === "string"
              ? item.description
              : "",
      });
    }
    return { results, used: results.length > 0 };
  } catch {
    return { results: [], used: false };
  } finally {
    clearTimeout(timer);
  }
}

export async function scrapeFirecrawl(url: string): Promise<{
  ok: boolean;
  url: string;
  title: string;
  markdown: string;
}> {
  const apiKey = process.env.FIRECRAWL_API_KEY;
  if (!apiKey) {
    return { ok: false, url, title: url, markdown: "" };
  }

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 16000);
  try {
    const res = await fetch("https://api.firecrawl.dev/v2/scrape", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        url,
        formats: ["markdown"],
        onlyMainContent: true,
        timeout: 12000,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      return { ok: false, url, title: url, markdown: "" };
    }

    const json = (await res.json()) as {
      success?: boolean;
      data?: { markdown?: string; metadata?: { title?: string } };
    };
    const markdown = (json.data?.markdown ?? "").slice(0, 16000);
    return {
      ok: Boolean(json.success && markdown.length > 80),
      url,
      title: json.data?.metadata?.title ?? url,
      markdown,
    };
  } catch {
    return { ok: false, url, title: url, markdown: "" };
  } finally {
    clearTimeout(timer);
  }
}

export async function fetchViaAnchorBrowser(
  url: string,
  serviceSummary: string
): Promise<{ ok: boolean; markdown: string; used: boolean }> {
  const apiKey = process.env.ANCHORBROWSER_API_KEY;
  if (!apiKey) {
    return { ok: false, markdown: "", used: false };
  }

  let sessionId: string | null = null;
  try {
    const createCtrl = new AbortController();
    const createTimer = setTimeout(() => createCtrl.abort(), 12000);
    try {
      const createRes = await fetch("https://api.anchorbrowser.io/v1/sessions", {
        method: "POST",
        headers: {
          "anchor-api-key": apiKey,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          session: { timeout: { max_duration: 2 } },
          browser: { extra_stealth: { active: true } },
        }),
        signal: createCtrl.signal,
      });
      if (!createRes.ok) {
        return { ok: false, markdown: "", used: false };
      }
      const created = (await createRes.json()) as { data?: { id?: string } };
      sessionId = created.data?.id ?? null;
    } finally {
      clearTimeout(createTimer);
    }

    if (!sessionId) {
      return { ok: false, markdown: "", used: false };
    }

    const fetchCtrl = new AbortController();
    const fetchTimer = setTimeout(() => fetchCtrl.abort(), 22000);
    try {
      const fetchRes = await fetch(
        `https://api.anchorbrowser.io/v1/tools/fetch-webpage?sessionId=${encodeURIComponent(sessionId)}`,
        {
          method: "POST",
          headers: {
            "anchor-api-key": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url,
            format: "markdown",
          }),
          signal: fetchCtrl.signal,
        }
      );

      if (fetchRes.ok) {
        const text = await fetchRes.text();
        let markdown = text;
        try {
          const parsed = JSON.parse(text) as {
            data?: { content?: string; markdown?: string } | string;
            content?: string;
            markdown?: string;
          };
          if (typeof parsed.data === "string") markdown = parsed.data;
          else if (parsed.data?.markdown) markdown = parsed.data.markdown;
          else if (parsed.data?.content) markdown = parsed.data.content;
          else if (parsed.markdown) markdown = parsed.markdown;
          else if (parsed.content) markdown = parsed.content;
        } catch {
          // Plain markdown body returned directly.
        }
        if (markdown.trim().length > 80) {
          return { ok: true, markdown: markdown.slice(0, 16000), used: true };
        }
      }

      // Fallback to perform-web-task if fetch-webpage returns empty.
      const taskRes = await fetch(
        `https://api.anchorbrowser.io/v1/tools/perform-web-task?sessionId=${encodeURIComponent(sessionId)}`,
        {
          method: "POST",
          headers: {
            "anchor-api-key": apiKey,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            url,
            prompt: `Copy the exact visible pricing text and any fee or promo fine print on this page related to: ${serviceSummary}. Return verbatim text only.`,
          }),
          signal: fetchCtrl.signal,
        }
      );
      if (taskRes.ok) {
        const taskJson = (await taskRes.json()) as {
          data?: { result?: string };
          result?: string;
        };
        const content = taskJson.data?.result ?? taskJson.result ?? "";
        if (typeof content === "string" && content.trim().length > 40) {
          return { ok: true, markdown: content.slice(0, 16000), used: true };
        }
      }
      return { ok: false, markdown: "", used: true };
    } finally {
      clearTimeout(fetchTimer);
    }
  } catch {
    return { ok: false, markdown: "", used: Boolean(sessionId) };
  } finally {
    if (sessionId) {
      await fetch(
        `https://api.anchorbrowser.io/v1/sessions/${encodeURIComponent(sessionId)}`,
        {
          method: "DELETE",
          headers: { "anchor-api-key": apiKey },
        }
      ).catch(() => {});
    }
  }
}
