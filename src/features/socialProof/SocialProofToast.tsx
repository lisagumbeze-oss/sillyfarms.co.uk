import { ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';

type NoticeType = 'purchase' | 'aggregate' | 'bestseller' | 'rating' | 'low_stock' | 'delivery';

interface NoticeItem {
  readonly id: string;
  readonly type: NoticeType;
  readonly productId: string;
  readonly productName: string;
  readonly productImage: string;
  readonly productUrl: string;
  readonly productKind: 'retail' | 'wholesale' | 'promo';
  readonly locationLabel: string;
  readonly timeBucket: string;
  readonly subtitle: string;
  readonly promoName?: string;
  readonly quantityLabel?: string;
}

interface FeedPayload {
  readonly enabled: boolean;
  readonly mode: 'purchases' | 'fallback' | 'disabled' | 'empty';
  readonly items: readonly NoticeItem[];
  readonly clientConfig: {
    readonly displaySeconds: number;
    readonly startDelaySeconds: number;
    readonly intervalSeconds: number;
    readonly maxPerSession: number;
    readonly excludePages: readonly string[];
    readonly position: 'bottom-left' | 'bottom-right';
  };
}

const MUTED_KEY = 'sf_social_proof_muted_v1';
const COUNT_KEY = 'sf_social_proof_count_v1';
const SEEN_KEY = 'sf_social_proof_seen_v1';
const AGE_KEY = 'sf_uk_age_verified_v1';

function readSessionBool(key: string): boolean {
  try {
    return window.sessionStorage.getItem(key) === 'true';
  } catch {
    return false;
  }
}

function writeSessionBool(key: string, val: boolean): void {
  try {
    window.sessionStorage.setItem(key, val ? 'true' : 'false');
  } catch {
    // Ignore storage errors
  }
}

function readSessionNumber(key: string): number {
  try {
    const raw = window.sessionStorage.getItem(key);
    const parsed = raw ? Number.parseInt(raw, 10) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

function writeSessionNumber(key: string, val: number): void {
  try {
    window.sessionStorage.setItem(key, String(val));
  } catch {
    // Ignore storage errors
  }
}

function readSeenProducts(): Set<string> {
  try {
    const raw = window.sessionStorage.getItem(SEEN_KEY);
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as unknown;
    return Array.isArray(arr) ? new Set(arr.filter((v): v is string => typeof v === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function writeSeenProducts(seen: Set<string>): void {
  try {
    window.sessionStorage.setItem(SEEN_KEY, JSON.stringify([...seen]));
  } catch {
    // Ignore storage errors
  }
}

function isAgeVerified(): boolean {
  try {
    return window.localStorage.getItem(AGE_KEY) === 'true';
  } catch {
    return false;
  }
}

function buildHeadline(item: NoticeItem): string {
  if (item.type === 'purchase') {
    if (item.productKind === 'wholesale') {
      return `A buyer in ${item.locationLabel} placed a bulk order for ${item.productName}`;
    }
    if (item.productKind === 'promo' && item.promoName) {
      return `Someone in ${item.locationLabel} bought ${item.productName} (${item.promoName})`;
    }
    return `Someone in ${item.locationLabel} bought ${item.productName}`;
  }
  if (item.type === 'bestseller') {
    return `Bestseller in the UK: ${item.productName}`;
  }
  if (item.type === 'rating') {
    return `${item.productName} · ${item.timeBucket}`;
  }
  if (item.type === 'low_stock') {
    return `${item.productName} — ${item.timeBucket}`;
  }
  return item.productName;
}

function sendBeaconEvent(event: 'view' | 'click' | 'dismiss'): void {
  try {
    const body = JSON.stringify({ event });
    if (navigator.sendBeacon) {
      const blob = new Blob([body], { type: 'application/json' });
      navigator.sendBeacon('/api/social-proof/events', blob);
    } else {
      fetch('/api/social-proof/events', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body,
        keepalive: true,
      }).catch(() => {});
    }
  } catch {
    // Ignore analytics errors
  }
}

export function SocialProofToast() {
  const { pathname } = useLocation();
  const [feed, setFeed] = useState<FeedPayload | null>(null);
  const [activeItem, setActiveItem] = useState<NoticeItem | null>(null);
  const [visible, setVisible] = useState(false);
  const [muted, setMuted] = useState<boolean>(() => readSessionBool(MUTED_KEY));
  const [paused, setPaused] = useState(false);
  const [ageReady, setAgeReady] = useState<boolean>(() => isAgeVerified());

  const hideTimerRef = useRef<number | null>(null);
  const nextTimerRef = useRef<number | null>(null);
  const remainingHideMsRef = useRef<number>(4000);
  const lastShowStartRef = useRef<number>(0);

  const isExcludedRoute = useMemo(() => {
    const defaultExcluded = ['/checkout', '/cart', '/admin', '/pages/contact', '/contact', '/policies/'];
    const list = feed?.clientConfig.excludePages ?? defaultExcluded;
    return list.some((prefix) => pathname.startsWith(prefix));
  }, [feed?.clientConfig.excludePages, pathname]);

  // Wait until AgeGate is confirmed
  useEffect(() => {
    if (ageReady) return;
    const id = window.setInterval(() => {
      if (isAgeVerified()) {
        setAgeReady(true);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [ageReady]);

  // Fetch sanitized feed once after idle
  useEffect(() => {
    if (muted || !ageReady) return;
    let cancelled = false;

    const load = () => {
      fetch('/api/social-proof', { credentials: 'same-origin' })
        .then((res) => (res.ok ? res.json() : null))
        .then((data: FeedPayload | null) => {
          if (!cancelled && data && data.enabled && data.items.length > 0) {
            setFeed(data);
          }
        })
        .catch(() => {});
    };

    const ric = (window as Window & { requestIdleCallback?: (cb: () => void) => number })
      .requestIdleCallback;
    if (typeof ric === 'function') {
      const handle = ric(load);
      return () => {
        cancelled = true;
        const cic = (window as Window & { cancelIdleCallback?: (h: number) => void })
          .cancelIdleCallback;
        if (typeof cic === 'function') cic(handle);
      };
    }

    const timer = window.setTimeout(load, 1200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [ageReady, muted]);

  const clearTimers = useCallback(() => {
    if (hideTimerRef.current !== null) {
      window.clearTimeout(hideTimerRef.current);
      hideTimerRef.current = null;
    }
    if (nextTimerRef.current !== null) {
      window.clearTimeout(nextTimerRef.current);
      nextTimerRef.current = null;
    }
  }, []);

  const dismissCurrent = useCallback(() => {
    clearTimers();
    setVisible(false);
    window.setTimeout(() => setActiveItem(null), 220);
  }, [clearTimers]);

  const handleMuteSession = useCallback(() => {
    setMuted(true);
    writeSessionBool(MUTED_KEY, true);
    sendBeaconEvent('dismiss');
    dismissCurrent();
  }, [dismissCurrent]);

  // Pick next unseen eligible item
  const pickNextItem = useCallback((): NoticeItem | null => {
    if (!feed || feed.items.length === 0) return null;
    const shownCount = readSessionNumber(COUNT_KEY);
    if (shownCount >= feed.clientConfig.maxPerSession) return null;

    const seen = readSeenProducts();
    const candidates = feed.items.filter(
      (item) => !seen.has(item.productId) && item.productUrl !== pathname
    );
    const chosen = candidates[0] ?? null;
    if (!chosen) return null;

    seen.add(chosen.productId);
    writeSeenProducts(seen);
    writeSessionNumber(COUNT_KEY, shownCount + 1);
    return chosen;
  }, [feed, pathname]);

  // Schedule cycle
  useEffect(() => {
    if (!feed || !feed.enabled || muted || !ageReady || isExcludedRoute) {
      clearTimers();
      setVisible(false);
      setActiveItem(null);
      return;
    }

    const scheduleNext = (delayMs: number) => {
      clearTimers();
      nextTimerRef.current = window.setTimeout(() => {
        if (document.hidden) {
          scheduleNext(5000);
          return;
        }
        const next = pickNextItem();
        if (!next) return;

        const displayMs = (feed.clientConfig.displaySeconds || 4) * 1000;
        remainingHideMsRef.current = displayMs;
        lastShowStartRef.current = Date.now();
        setActiveItem(next);
        setVisible(true);
        sendBeaconEvent('view');

        hideTimerRef.current = window.setTimeout(() => {
          setVisible(false);
          window.setTimeout(() => setActiveItem(null), 220);
          scheduleNext((feed.clientConfig.intervalSeconds || 30) * 1000);
        }, displayMs);
      }, delayMs);
    };

    const startMs = (feed.clientConfig.startDelaySeconds || 9) * 1000;
    scheduleNext(startMs);

    return () => {
      clearTimers();
    };
  }, [ageReady, clearTimers, feed, isExcludedRoute, muted, pickNextItem]);

  // Pause / resume on hover or focus
  useEffect(() => {
    if (!activeItem || !visible || !feed) return;
    if (paused) {
      if (hideTimerRef.current !== null) {
        window.clearTimeout(hideTimerRef.current);
        hideTimerRef.current = null;
      }
      const elapsed = Date.now() - lastShowStartRef.current;
      remainingHideMsRef.current = Math.max(800, remainingHideMsRef.current - elapsed);
    } else if (hideTimerRef.current === null) {
      lastShowStartRef.current = Date.now();
      hideTimerRef.current = window.setTimeout(() => {
        setVisible(false);
        window.setTimeout(() => setActiveItem(null), 220);
      }, remainingHideMsRef.current);
    }
  }, [activeItem, feed, paused, visible]);

  // Esc key dismisses
  useEffect(() => {
    if (!activeItem) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        sendBeaconEvent('dismiss');
        dismissCurrent();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeItem, dismissCurrent]);

  if (muted || isExcludedRoute || !activeItem) {
    return null;
  }

  const headline = buildHeadline(activeItem);
  const campaignUrl = `${activeItem.productUrl}?utm_source=site&utm_medium=social_proof&utm_campaign=recent_purchase`;
  const accessibleLinkLabel = `${headline}, ${activeItem.subtitle}. View product`;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
      className={`fixed bottom-[calc(env(safe-area-inset-bottom,0px)+176px)] left-3 right-3 sm:bottom-5 sm:left-[84px] sm:right-auto sm:w-[336px] z-40 transition-[transform,opacity] duration-200 ease-out motion-reduce:transition-opacity motion-reduce:translate-y-0 ${
        visible ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-2 pointer-events-none'
      }`}
    >
      <div className="relative flex items-center gap-3 rounded-2xl border border-white/15 bg-[#101010]/95 p-3 pr-9 text-white shadow-2xl backdrop-blur-md">
        <Link
          to={campaignUrl}
          aria-label={accessibleLinkLabel}
          onClick={() => sendBeaconEvent('click')}
          className="flex min-h-[44px] flex-1 items-center gap-3 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd875]"
        >
          {activeItem.productImage ? (
            <img
              src={activeItem.productImage}
              alt=""
              width={48}
              height={48}
              loading="lazy"
              decoding="async"
              className="h-12 w-12 shrink-0 rounded-xl border border-white/10 bg-black object-cover"
            />
          ) : (
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-white/10 bg-black text-[#ffd875]">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
          )}

          <div className="min-w-0 flex-1 space-y-0.5">
            <p className="line-clamp-2 text-xs font-semibold leading-snug text-white">
              {headline}
            </p>
            <p className="flex items-center gap-1.5 text-[11px] text-white/60">
              {activeItem.type === 'purchase' ? (
                <ShieldCheck className="h-3 w-3 shrink-0 text-[#ffd875]" aria-hidden="true" />
              ) : null}
              <span className="truncate">{activeItem.subtitle}</span>
            </p>
          </div>
        </Link>

        <div className="absolute right-2 top-2 flex flex-col items-end gap-1">
          <button
            type="button"
            onClick={() => {
              sendBeaconEvent('dismiss');
              dismissCurrent();
            }}
            aria-label="Dismiss notification"
            className="flex h-6 w-6 items-center justify-center rounded-full text-white/55 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={handleMuteSession}
            aria-label="Don't show purchase notifications again this session"
            className="px-1 text-[10px] text-white/40 hover:text-white/80 cursor-pointer"
          >
            Hide
          </button>
        </div>
      </div>
    </div>
  );
}
