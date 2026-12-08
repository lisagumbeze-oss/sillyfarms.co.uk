import { STORE_CONFIG } from '../config/store.ts';

const gbpFormatter = new Intl.NumberFormat(STORE_CONFIG.locale, {
  style: 'currency',
  currency: STORE_CONFIG.currency,
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function formatGBP(amount: number): string {
  if (!Number.isFinite(amount)) {
    return `${STORE_CONFIG.currencySymbol}0.00`;
  }
  return gbpFormatter.format(amount);
}
