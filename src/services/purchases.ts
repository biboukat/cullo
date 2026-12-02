import { getIsPro, setIsPro } from '../storage/mmkv';

export type PlanId = 'lifetime' | 'annual';

export interface PaywallPackage {
  id: PlanId;
  title: string;
  priceString: string;
  badge?: string;
  subtitle: string;
}

export const PAYWALL_PACKAGES: PaywallPackage[] = [
  {
    id: 'lifetime',
    title: 'Lifetime Access',
    priceString: '$9.99',
    badge: 'PAY ONCE, OWN FOREVER',
    subtitle: 'One-time purchase. Zero subscriptions, all future updates.',
  },
  {
    id: 'annual',
    title: 'Annual Plan',
    priceString: '$9.99 / yr',
    subtitle: 'Flexible yearly access. Cancel anytime.',
  },
];

/**
 * Stubbed RevenueCat initialization.
 * Replace with `Purchases.configure({ apiKey })` in Stage 4 / production.
 */
export async function initializePurchases(): Promise<void> {
  // No-op in MVP mock mode
}

/**
 * Purchases a package (mocked via MMKV until RevenueCat keys are configured).
 */
export async function purchasePackage(
  _planId: PlanId,
): Promise<{ success: boolean; isPro: boolean }> {
  await new Promise((resolve) => setTimeout(resolve, 350));
  setIsPro(true);
  return { success: true, isPro: true };
}

/**
 * Restores previous purchases (checks MMKV in mock mode).
 */
export async function restorePurchases(): Promise<{
  restored: boolean;
  isPro: boolean;
}> {
  await new Promise((resolve) => setTimeout(resolve, 300));
  const isPro = getIsPro();
  return { restored: isPro, isPro };
}

/**
 * Dev/testing helper to toggle Pro status in MMKV.
 */
export function devTogglePro(): boolean {
  const next = !getIsPro();
  setIsPro(next);
  return next;
}
