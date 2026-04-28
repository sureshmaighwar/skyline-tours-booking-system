import { daPolicyOverlay } from "./da";
import { dePolicyOverlay } from "./de";
import { elPolicyOverlay } from "./el";
import { esPolicyOverlay } from "./es";
import { frPolicyOverlay } from "./fr";
import { itPolicyOverlay } from "./it";
import { jaPolicyOverlay } from "./ja";
import { koPolicyOverlay } from "./ko";
import { ruPolicyOverlay } from "./ru";
import { trPolicyOverlay } from "./tr";
import { zhHansPolicyOverlay } from "./zhHans";

/** Full translated policy subtree per non-English locale (merged over English master in `index.ts`). */
export const POLICY_LOCALE_OVERLAYS: Partial<Record<string, Record<string, unknown>>> = {
  da: daPolicyOverlay,
  de: dePolicyOverlay,
  fr: frPolicyOverlay,
  es: esPolicyOverlay,
  it: itPolicyOverlay,
  ru: ruPolicyOverlay,
  tr: trPolicyOverlay,
  el: elPolicyOverlay,
  ko: koPolicyOverlay,
  ja: jaPolicyOverlay,
  "zh-Hans": zhHansPolicyOverlay,
};
