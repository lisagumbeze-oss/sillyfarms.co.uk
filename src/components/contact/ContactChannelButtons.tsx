import {
  buildContactChannelHref,
  CONTACT_CHANNELS_CONFIG,
  getEnabledContactChannels,
  trackContactClick,
  type ContactChannel,
  type ContactClickLocation,
  type ContactLinkParams,
} from '../../config/contactChannels.ts';

interface ContactChannelButtonsProps {
  readonly linkParams: ContactLinkParams;
  readonly location: ContactClickLocation;
  readonly productId?: string;
  readonly productName?: string;
  readonly category?: string;
  readonly pageType?: string;
  readonly variant?: 'card' | 'product' | 'labelled' | 'compact';
  readonly whatsappLabel?: string;
  readonly telegramLabel?: string;
  readonly className?: string;
}

function getChannelAriaLabel(channel: ContactChannel, productName?: string): string {
  if (productName) {
    return channel === 'whatsapp'
      ? `Chat on WhatsApp about ${productName}`
      : `Message us on Telegram about ${productName}`;
  }
  return channel === 'whatsapp' ? 'Chat on WhatsApp' : 'Message us on Telegram';
}

function getChannelStyleClasses(
  channel: ContactChannel,
  iconStyle: 'brand' | 'mono' | 'themed'
): string {
  if (iconStyle === 'mono') {
    return 'bg-white/12 text-white border border-white/20 hover:bg-white/20';
  }
  if (iconStyle === 'themed') {
    return 'bg-[#ffd875] text-black hover:bg-[#ffe59c]';
  }
  return channel === 'whatsapp'
    ? 'bg-[#25D366] text-white hover:bg-[#1ebe5d]'
    : 'bg-[#229ED9] text-white hover:bg-[#1b8cc2]';
}

export function ContactChannelButtons({
  linkParams,
  location,
  productId,
  productName,
  category,
  pageType,
  variant = 'product',
  whatsappLabel = 'Chat on WhatsApp',
  telegramLabel = 'Message on Telegram',
  className = '',
}: ContactChannelButtonsProps) {
  const channels = getEnabledContactChannels();
  if (channels.length === 0) return null;

  const iconStyle = CONTACT_CHANNELS_CONFIG.iconStyle;

  if (variant === 'labelled') {
    return (
      <div className={`flex flex-wrap items-center gap-2.5 ${className}`}>
        {channels.map((channel) => {
          const href = buildContactChannelHref(channel, { ...linkParams, location });
          const ariaLabel = getChannelAriaLabel(channel, productName);
          const label = channel === 'whatsapp' ? whatsappLabel : telegramLabel;
          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={() =>
                trackContactClick({ channel, location, productId, category, pageType })
              }
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-full px-5 text-xs sm:text-sm font-bold shadow-sm transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd875] focus-visible:ring-offset-2 focus-visible:ring-offset-black ${getChannelStyleClasses(
                channel,
                iconStyle
              )}`}
            >
              <svg className="h-4 w-4 shrink-0" aria-hidden="true">
                <use href={`#sf-icon-${channel}`} />
              </svg>
              <span>{label}</span>
            </a>
          );
        })}
      </div>
    );
  }

  if (variant === 'card') {
    return (
      <div className={`flex items-center gap-1 ${className}`}>
        {channels.map((channel) => {
          const href = buildContactChannelHref(channel, { ...linkParams, location });
          const ariaLabel = getChannelAriaLabel(channel, productName);
          return (
            <a
              key={channel}
              href={href}
              target="_blank"
              rel="noopener noreferrer nofollow"
              aria-label={ariaLabel}
              title={ariaLabel}
              onClick={() =>
                trackContactClick({ channel, location, productId, category, pageType })
              }
              className="group/icon inline-flex h-[44px] w-[44px] items-center justify-center rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd875]"
            >
              <span
                className={`inline-flex h-9 w-9 items-center justify-center rounded-full shadow-sm transition-transform duration-150 group-hover/icon:-translate-y-0.5 motion-reduce:group-hover/icon:translate-y-0 ${getChannelStyleClasses(
                  channel,
                  iconStyle
                )}`}
              >
                <svg className="h-[18px] w-[18px]" aria-hidden="true">
                  <use href={`#sf-icon-${channel}`} />
                </svg>
              </span>
            </a>
          );
        })}
      </div>
    );
  }

  // 'product' or 'compact' icon-only row (44px target)
  return (
    <div className={`flex items-center gap-2 ${className}`}>
      {channels.map((channel) => {
        const href = buildContactChannelHref(channel, { ...linkParams, location });
        const ariaLabel = getChannelAriaLabel(channel, productName);
        return (
          <a
            key={channel}
            href={href}
            target="_blank"
            rel="noopener noreferrer nofollow"
            aria-label={ariaLabel}
            title={ariaLabel}
            onClick={() =>
              trackContactClick({ channel, location, productId, category, pageType })
            }
            className={`inline-flex h-11 w-11 items-center justify-center rounded-full shadow-md transition-transform duration-150 hover:-translate-y-0.5 motion-reduce:hover:translate-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#ffd875] focus-visible:ring-offset-2 focus-visible:ring-offset-black ${getChannelStyleClasses(
              channel,
              iconStyle
            )}`}
          >
            <svg className="h-5 w-5" aria-hidden="true">
              <use href={`#sf-icon-${channel}`} />
            </svg>
          </a>
        );
      })}
    </div>
  );
}
