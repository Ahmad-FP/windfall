"use node";

import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action } from "./_generated/server";

export const mintStreamingToken = action({
  args: { clientKey: v.string() },
  handler: async (ctx, args) => {
    await ctx.runMutation(internal.audits.consumeVoiceTokenLimit, {
      clientKey: args.clientKey.slice(0, 64) || "anonymous",
    });

    const apiKey = process.env.ASSEMBLYAI_API_KEY;
    if (!apiKey) {
      throw new Error("Voice transcription is not configured on this deployment.");
    }

    const res = await fetch(
      "https://streaming.assemblyai.com/v3/token?expires_in_seconds=60",
      {
        method: "GET",
        headers: { Authorization: apiKey },
      }
    );

    if (!res.ok) {
      throw new Error(`AssemblyAI token request failed (HTTP ${res.status}).`);
    }

    const data = (await res.json()) as {
      token?: string;
      expires_in_seconds?: number;
    };

    if (!data.token) {
      throw new Error("AssemblyAI returned an empty streaming token.");
    }

    return {
      token: data.token,
      expiresInSeconds: data.expires_in_seconds ?? 60,
    };
  },
});
