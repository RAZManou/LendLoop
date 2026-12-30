/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as automation from "../automation.js";
import type * as crons from "../crons.js";
import type * as http from "../http.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_automationBodies from "../lib/automationBodies.js";
import type * as lib_displayName from "../lib/displayName.js";
import type * as lib_errors from "../lib/errors.js";
import type * as lib_loanData from "../lib/loanData.js";
import type * as lib_loanRules from "../lib/loanRules.js";
import type * as lib_loanView from "../lib/loanView.js";
import type * as lib_outbox from "../lib/outbox.js";
import type * as lib_outboxRules from "../lib/outboxRules.js";
import type * as lib_signing from "../lib/signing.js";
import type * as lib_toolFields from "../lib/toolFields.js";
import type * as lib_validators from "../lib/validators.js";
import type * as loans from "../loans.js";
import type * as notifications from "../notifications.js";
import type * as outbox from "../outbox.js";
import type * as seed from "../seed.js";
import type * as tools from "../tools.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  automation: typeof automation;
  crons: typeof crons;
  http: typeof http;
  "lib/auth": typeof lib_auth;
  "lib/automationBodies": typeof lib_automationBodies;
  "lib/displayName": typeof lib_displayName;
  "lib/errors": typeof lib_errors;
  "lib/loanData": typeof lib_loanData;
  "lib/loanRules": typeof lib_loanRules;
  "lib/loanView": typeof lib_loanView;
  "lib/outbox": typeof lib_outbox;
  "lib/outboxRules": typeof lib_outboxRules;
  "lib/signing": typeof lib_signing;
  "lib/toolFields": typeof lib_toolFields;
  "lib/validators": typeof lib_validators;
  loans: typeof loans;
  notifications: typeof notifications;
  outbox: typeof outbox;
  seed: typeof seed;
  tools: typeof tools;
  users: typeof users;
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

export declare const components: {};
