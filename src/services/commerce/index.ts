import type { CommerceProvider } from './CommerceProvider.ts';
import { MockCommerceProvider } from './MockCommerceProvider.ts';
import { PostgresCommerceProvider } from './PostgresCommerceProvider.ts';

export function createCommerceProvider(
  mode: 'postgres' | 'mock' = 'postgres'
): CommerceProvider {
  return mode === 'mock'
    ? new MockCommerceProvider()
    : new PostgresCommerceProvider();
}

export const commerceProvider: CommerceProvider = createCommerceProvider('postgres');
export { CatalogueUnavailableError } from './PostgresCommerceProvider.ts';
export type { CommerceProvider, CheckoutAttemptResult } from './CommerceProvider.ts';
