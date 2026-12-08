import type { CommerceProvider } from './CommerceProvider.ts';
import { MockCommerceProvider } from './MockCommerceProvider.ts';

export const commerceProvider: CommerceProvider = new MockCommerceProvider();
export type { CommerceProvider, CheckoutAttemptResult } from './CommerceProvider.ts';
