/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as audits from "../audits.js";
import type * as http from "../http.js";
import type * as lib_accuracySet from "../lib/accuracySet.js";
import type * as lib_daytonaOcr from "../lib/daytonaOcr.js";
import type * as lib_providers from "../lib/providers.js";
import type * as lib_samples from "../lib/samples.js";
import type * as lib_types from "../lib/types.js";
import type * as lib_verify from "../lib/verify.js";
import type * as pipeline from "../pipeline.js";
import type * as staticHosting from "../staticHosting.js";
import type * as voice from "../voice.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  audits: typeof audits;
  http: typeof http;
  "lib/accuracySet": typeof lib_accuracySet;
  "lib/daytonaOcr": typeof lib_daytonaOcr;
  "lib/providers": typeof lib_providers;
  "lib/samples": typeof lib_samples;
  "lib/types": typeof lib_types;
  "lib/verify": typeof lib_verify;
  pipeline: typeof pipeline;
  staticHosting: typeof staticHosting;
  voice: typeof voice;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  selfHosting: import("@convex-dev/static-hosting/_generated/component.js").ComponentApi<"selfHosting">;
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
