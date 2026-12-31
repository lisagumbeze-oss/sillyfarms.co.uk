/**
 * Single inline SVG sprite rendered once per page.
 * All WhatsApp, Telegram, and Back-to-top icons reference these <symbol>s via <use>,
 * avoiding duplicate SVG markup across product grids and zero external icon requests.
 */
export function ContactIconSprite() {
  return (
    <svg
      aria-hidden="true"
      focusable="false"
      width="0"
      height="0"
      style={{ position: 'absolute', width: 0, height: 0, overflow: 'hidden' }}
    >
      <defs>
        {/* Official WhatsApp glyph */}
        <symbol id="sf-icon-whatsapp" viewBox="0 0 24 24">
          <path
            fill="currentColor"
            d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.34.16 11.9c0 2.1.55 4.14 1.59 5.95L0 24l6.33-1.66a11.86 11.86 0 0 0 5.73 1.46h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.17-3.45-8.42ZM12.07 21.78h-.01a9.87 9.87 0 0 1-5.03-1.38l-.36-.21-3.76.99 1-3.66-.24-.38a9.86 9.86 0 0 1-1.51-5.24c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.9 6.99c0 5.45-4.44 9.88-9.88 9.88Zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.05-.17-.3-.02-.46.13-.61.13-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.07-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.06 2.88 1.21 3.08.15.2 2.09 3.19 5.06 4.47.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.09 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35Z"
          />
        </symbol>

        {/* Official Telegram paper-plane glyph */}
        <symbol id="sf-icon-telegram" viewBox="0 0 24 24">
          <path
            fill="currentColor"
            d="M21.94 3.47a1.5 1.5 0 0 0-1.63-.24L2.46 10.67a1.43 1.43 0 0 0 .11 2.67l4.38 1.46 1.68 5.28a1.15 1.15 0 0 0 1.92.46l2.43-2.36 4.47 3.29a1.48 1.48 0 0 0 2.33-.88l2.58-15.69a1.5 1.5 0 0 0-.42-1.43Zm-3.68 4.02-8.1 7.28a.6.6 0 0 0-.19.38l-.33 2.87-.97-3.07 9.59-7.46Z"
          />
        </symbol>

        {/* Clean arrow-up glyph for Back to top */}
        <symbol id="sf-icon-arrow-up" viewBox="0 0 24 24">
          <path
            fill="none"
            stroke="currentColor"
            strokeWidth="2.25"
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M12 19V5m0 0-6 6m6-6 6 6"
          />
        </symbol>
      </defs>
    </svg>
  );
}
