import rawConfig from '../../contact-channels.config.json';

export type ContactChannel = 'whatsapp' | 'telegram';

export type ContactClickLocation =
  | 'product_page'
  | 'shop_card'
  | 'dock'
  | 'cart'
  | 'contact_page'
  | 'wholesale'
  | 'order'
  | 'crypto'
  | 'footer'
  | 'mobile_menu'
  | 'not_found'
  | 'search_empty';

export interface ClientContactChannelsConfig {
  readonly enabled: boolean;
  readonly linkMode: 'server' | 'direct';
  readonly whatsapp: { readonly enabled: boolean };
  readonly telegram: { readonly enabled: boolean };
  readonly dock: {
    readonly side: 'left' | 'right';
    readonly backToTop: boolean;
    readonly showAfterScrollPx: number;
  };
  readonly iconStyle: 'brand' | 'mono' | 'themed';
  readonly showPriceInMessage: boolean;
  readonly excludePages: readonly string[];
  readonly telegramClipboardFallback: boolean;
}

export const CONTACT_CHANNELS_CONFIG: ClientContactChannelsConfig =
  rawConfig as ClientContactChannelsConfig;

export interface ContactLinkParams {
  readonly productSlug?: string;
  readonly variantId?: string;
  readonly quantity?: number;
  readonly context?: 'product' | 'cart' | 'wholesale' | 'order' | 'crypto' | 'contact' | 'general' | '404' | 'search';
  readonly items?: string;
  readonly invoiceNumber?: string;
  readonly category?: string;
  readonly orderToken?: string;
  readonly path?: string;
  readonly pageTitle?: string;
  readonly location?: ContactClickLocation;
}

/**
 * Builds a server-side redirect URL (/contact/whatsapp or /contact/telegram).
 * Never embeds any phone number, username, or personal customer data.
 */
export function buildContactChannelHref(
  channel: ContactChannel,
  params: ContactLinkParams = {}
): string {
  const sp = new URLSearchParams();
  if (params.productSlug) sp.set('p', params.productSlug);
  if (params.variantId) sp.set('v', params.variantId);
  if (typeof params.quantity === 'number' && params.quantity > 1) {
    sp.set('q', String(Math.min(999, Math.floor(params.quantity))));
  }
  if (params.context) sp.set('ctx', params.context);
  if (params.items) sp.set('items', params.items);
  if (params.invoiceNumber) sp.set('inv', params.invoiceNumber);
  if (params.category) sp.set('cat', params.category);
  if (params.orderToken) sp.set('ot', params.orderToken);
  if (params.path) sp.set('path', params.path);
  if (params.pageTitle) sp.set('pt', params.pageTitle.slice(0, 90));
  if (params.location) sp.set('loc', params.location);

  const qs = sp.toString();
  return `/contact/${channel}${qs ? `?${qs}` : ''}`;
}

export function encodeContactItemsParam(
  items: readonly { productSlug: string; variantId?: string; quantity: number }[]
): string {
  return items
    .filter((i) => i.productSlug && i.quantity > 0)
    .slice(0, 20)
    .map((i) => `${i.productSlug}:${i.variantId ?? ''}:${Math.min(999, Math.floor(i.quantity))}`)
    .join(',');
}

export function isContactExcludedPath(pathname: string): boolean {
  if (!CONTACT_CHANNELS_CONFIG.enabled) return true;
  return CONTACT_CHANNELS_CONFIG.excludePages.some((prefix) =>
    pathname.startsWith(prefix)
  );
}

export function getEnabledContactChannels(): readonly ContactChannel[] {
  if (!CONTACT_CHANNELS_CONFIG.enabled) return [];
  const channels: ContactChannel[] = [];
  if (CONTACT_CHANNELS_CONFIG.whatsapp.enabled) channels.push('whatsapp');
  if (CONTACT_CHANNELS_CONFIG.telegram.enabled) channels.push('telegram');
  return channels;
}

export function trackContactClick(payload: {
  channel: ContactChannel;
  location: ContactClickLocation;
  productId?: string;
  category?: string;
  pageType?: string;
}): void {
  try {
    const win = window as Window & {
      gtag?: (cmd: string, event: string, params: Record<string, unknown>) => void;
    };
    if (typeof win.gtag === 'function') {
      win.gtag('event', 'contact_click', {
        channel: payload.channel,
        location: payload.location,
        product_id: payload.productId ?? undefined,
        category: payload.category ?? undefined,
        page_type: payload.pageType ?? undefined,
      });
    }

    const body = JSON.stringify({
      channel: payload.channel,
      location: payload.location,
      product_id: payload.productId ?? null,
      category: payload.category ?? null,
      page_type: payload.pageType ?? null,
    });

    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/contact-channels/events', blob);
    } else {
      fetch('/api/contact-channels/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Analytics must never block navigation
  }
}
