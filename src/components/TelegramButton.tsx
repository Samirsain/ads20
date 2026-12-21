// Floating "Join Telegram" button, on every page. Pure link + CSS (globals.css .tg-fab), no client JS.
export default function TelegramButton() {
  return (
    <a
      href="https://t.me/+StO-FnicA3JhNDc9"
      target="_blank"
      rel="noopener noreferrer"
      aria-label="Join Ads2Pub on Telegram"
      className="tg-fab"
    >
      <svg viewBox="0 0 24 24" aria-hidden="true" className="tg-fab-icon">
        <path
          fill="currentColor"
          d="M9.78 18.65l.28-4.23 7.68-6.92c.34-.31-.07-.46-.52-.19L7.74 13.3 3.64 12c-.88-.25-.89-.86.2-1.3l15.97-6.16c.73-.33 1.43.18 1.15 1.3l-2.72 12.81c-.19.91-.74 1.13-1.5.71l-4.14-3.06-1.99 1.93c-.23.23-.42.42-.83.42z"
        />
      </svg>
      <span className="tg-fab-label">Join Telegram</span>
    </a>
  )
}
