export function WhatsAppIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg aria-hidden="true" className={className}>
      <use href="#sf-icon-whatsapp" />
    </svg>
  );
}
