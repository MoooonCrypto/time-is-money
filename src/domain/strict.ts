// 厳格モード and the two ways out of everything:
//   - 全て無効化: switches every template off (strict ones start a 24 hour release timer), ends a plain lockdown.
//   - 緊急解除: three a month; releases strict templates and a strict lockdown at once.
// The app cannot stop the person from revoking Screen Time access in iOS Settings or deleting the app,
// nor from changing the clock; this only removes the ways out *inside* the app.

import { EMERGENCY_PER_MONTH, RELEASE_HOURS, type AppConfig, type Rule } from "./config";
import { endDetox } from "./detox";

const HOUR_MS = 3_600_000;

/** A strict template whose release timer has run out is just a switched-off template. */
export function settleReleases(config: AppConfig, nowMs: number): AppConfig {
  let changed = false;
  const rules = config.rules.map((r) => {
    if (r.strict && r.releaseAt !== null && r.releaseAt <= nowMs) {
      changed = true;
      return { ...r, enabled: false, strict: false, releaseAt: null };
    }
    return r;
  });
  return changed ? { ...config, rules } : config;
}

/** Strict templates cannot be switched off, edited or deleted (only released, which takes 24 hours). */
export function isLocked(rule: Rule): boolean {
  return rule.strict;
}

export function isReleasing(rule: Rule): boolean {
  return rule.strict && rule.releaseAt !== null;
}

export function releaseRemainingMs(rule: Rule, nowMs: number): number {
  return rule.releaseAt === null ? 0 : Math.max(0, rule.releaseAt - nowMs);
}

/** Makes a template that is on strict. Irreversible except through the release timer. */
export function makeStrict(config: AppConfig, ruleId: string): AppConfig {
  return {
    ...config,
    rules: config.rules.map((r) => (r.id === ruleId ? { ...r, enabled: true, strict: true, releaseAt: null } : r)),
  };
}

/** Starts the 24 hour release timer of a strict template. */
export function startRelease(config: AppConfig, ruleId: string, nowMs: number): AppConfig {
  return {
    ...config,
    rules: config.rules.map((r) => (r.id === ruleId && r.strict && r.releaseAt === null ? { ...r, releaseAt: nowMs + RELEASE_HOURS * HOUR_MS } : r)),
  };
}

export function cancelRelease(config: AppConfig, ruleId: string): AppConfig {
  return { ...config, rules: config.rules.map((r) => (r.id === ruleId && r.strict ? { ...r, releaseAt: null } : r)) };
}

/** 全て無効化: plain templates off now, strict ones start their timers, a plain lockdown ends. Nothing is deleted. */
export function disableAll(config: AppConfig, nowMs: number): AppConfig {
  const rules = config.rules.map((r) => {
    if (!r.strict) return r.enabled ? { ...r, enabled: false } : r;
    return r.releaseAt === null ? { ...r, releaseAt: nowMs + RELEASE_HOURS * HOUR_MS } : r;
  });
  const detox = config.detox.strict ? config.detox : endDetox(config).detox;
  return { ...config, rules, detox };
}

/** Is there anything 全て無効化 would change? */
export function hasAnythingToDisable(config: AppConfig, nowMs: number): boolean {
  const running = config.detox.endsAt !== null && config.detox.endsAt > nowMs;
  return (
    config.rules.some((r) => (r.strict ? r.releaseAt === null : r.enabled)) || (running && !config.detox.strict)
  );
}

/** Emergency releases already used in the calendar month of `nowMs`. */
export function emergencyUsedThisMonth(config: AppConfig, nowMs: number): number {
  const now = new Date(nowMs);
  return config.emergency.usedAt.filter((t) => {
    const d = new Date(t);
    return d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
  }).length;
}

export function emergencyRemaining(config: AppConfig, nowMs: number): number {
  return Math.max(0, EMERGENCY_PER_MONTH - emergencyUsedThisMonth(config, nowMs));
}

/** 緊急解除: everything off at once, strict included, no timer. The use is recorded. */
export function emergencyRelease(config: AppConfig, nowMs: number): AppConfig {
  if (emergencyRemaining(config, nowMs) <= 0) return config;
  const rules = config.rules.map((r) => ({ ...r, enabled: false, strict: false, releaseAt: null }));
  const detox = endDetox(config).detox;
  return { ...config, rules, detox: { ...detox, strict: false }, emergency: { usedAt: [...config.emergency.usedAt, nowMs].slice(-24) } };
}

/** Texts the person has to type to confirm. */
export const CONFIRM_DISABLE_ALL = "全て無効化";
export const CONFIRM_EMERGENCY = "緊急解除";
