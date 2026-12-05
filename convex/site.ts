/**
 * Public website data (signed-out). docs/contracts/MARKETING_SITE.md §11c.
 *
 *   api.site.modules → [{ key, label, description }] — the modules a school can
 *   license, in display order, straight from the product catalogue
 *   (convex/core/modules.ts), so the website never advertises a module the
 *   product does not have.
 */
import { query } from "./_generated/server";
import { MODULE_KEYS, MODULES } from "./core/modules";
import { READ_ONLY_GRACE_DAYS, TRIAL_DEFAULT_DAYS } from "./model/schoolLifecycle";

export const modules = query({
  args: {},
  handler: async () => MODULE_KEYS.map((key) => ({ key, label: MODULES[key].label, description: MODULES[key].description })),
});

/** Facts the website may state about the free trial. */
export const trialFacts = query({
  args: {},
  handler: async () => ({ trialDays: TRIAL_DEFAULT_DAYS, readOnlyDaysAfterTrial: READ_ONLY_GRACE_DAYS }),
});
