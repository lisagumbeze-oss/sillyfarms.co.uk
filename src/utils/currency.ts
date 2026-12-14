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

export function formatMinorGBP(priceMinorUnits: number): string {
  if (!Number.isFinite(priceMinorUnits)) {
    return `${STORE_CONFIG.currencySymbol}0.00`;
  }
  const safeMinorUnits = Math.trunc(priceMinorUnits);
  const sign = safeMinorUnits < 0 ? '-' : '';
  const absUnits = Math.abs(safeMinorUnits);
  const wholePounds = Math.floor(absUnits / 100);
  const remainderPence = absUnits % 100;
  const formattedWhole = new Intl.NumberFormat(STORE_CONFIG.locale, {
    maximumFractionDigits: 0,
  }).format(wholePounds);
  return `${sign}${STORE_CONFIG.currencySymbol}${formattedWhole}.${String(
    remainderPence
  ).padStart(2, '0')}`;
}
