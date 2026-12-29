# PaisaWin Integration Guide

PaisaX.in uses its dedicated CPL offer dashboard and `POST /api/postback/paisax`.
Configure the same server-only `PAISAX_POSTBACK_SECRET` on both services and apply
`prisma/sql/2026-12-29-paisax-offer.up.sql` before rollout. The PaisaX receiver
accepts only backend-verified signups tied to a recorded PaisaX click. Admins review
those leads under **PaisaX.in Offer**. Approved leads use the registration wallet ledger.

How PaisaWin (or any partner site) reports successful registrations to Ads2Pub.
Every attributed registration is tracked against its original link. The publisher
dashboard shows aggregate registration progress, and individual audit records are
available to admins.

## 1. Tracking flow

1. A publisher shares their tracking link: `https://<ads2pub-domain>/t/<code>`.
2. Ads2Pub records the click and redirects the visitor to the landing page with two
   query parameters appended:

   ```
   https://paisawin.online/register?ref=<code>&click_id=<click_id>
   ```

3. **PaisaWin must store `ref` and `click_id`** (e.g. in the session or on the pending
   user record) and keep them through the whole registration journey.
4. On successful signup, send `status=registration_pending` to record attribution with zero credit.
5. When the backend verifies the first completed game, send `status=game_completed` using the
   same user ID and link. Only this callback can credit a publisher reward. Opening a game page,
   logging in, or starting a game without completing it does not qualify. A completed win or loss qualifies.

## 2. Postback endpoint

```http
POST https://<ads2pub-domain>/api/postback
Content-Type: application/json
```

| Field      | Required | Description |
|------------|----------|-------------|
| `code`     | yes*     | The `ref` value received on the landing URL. *May be omitted when `click_id` is sent: the click identifies the link. |
| `uid`      | yes      | PaisaWin's unique registration reference (user ID). **One `uid` is counted once, ever** — retries are safe. Max 191 chars. |
| `secret`   | yes      | Shared postback secret (Admin → Settings → Postback API Secret Token). Server-to-server only — never expose it in browser code. |
| `click_id` | recommended | The `click_id` received on the landing URL. Stored on the conversion for attribution. If sent, it must belong to the same link or the event is rejected. |
| `status`   | required for publisher credit | `registration_pending` records signup without credit; `game_completed` credits the first verified completed game. |
| `type`     | optional | `publisher` or `traffic`. Auto-detected from `code` when omitted. |

Example:

```bash
curl -X POST https://<ads2pub-domain>/api/postback \
  -H "Content-Type: application/json" \
  -d '{"code":"A1B2C3D4E5","uid":"PW-987654","click_id":"Xk3...","status":"game_completed","secret":"<postback-secret>"}'
```

### GET alternative

For panels that can only fire a URL:

```http
GET https://<ads2pub-domain>/api/postback?code=A1B2C3D4E5&uid=PW-987654&click_id=Xk3...&status=game_completed&secret=<postback-secret>
```

Aliases: `code` (`ref`, `ref_code`, `subid`, `sub_id`), `uid` (`user_id`, `userid`,
`external_user_id`), `click_id` (`clickid`), `secret` (`key`). Form-encoded POST bodies
are accepted too. Prefer POST: GET URLs (including the secret) end up in access logs.

## 3. Responses

| HTTP | Body | Meaning | Retry? |
|------|------|---------|--------|
| 200 | `{"success":true,"pending":true,"credited":0}` | Signup recorded, awaiting game completion. | No |
| 200 | `{"success":true,"credited":0.10}` | Verified conversion recorded (amount follows publisher rate). | No |
| 200 | `{"success":false,"reason":"duplicate"}` | This `uid` was already counted. | No |
| 200 | `{"success":false,"reason":"Invalid secret"}` | Wrong / missing secret. | No — fix config |
| 200 | `{"success":false,"reason":"link not found"}` | Unknown `code`. | No |
| 200 | `{"success":false,"reason":"click_id belongs to a different link"}` | Attribution mismatch — left for admin review. | No |
| 200 | `{"success":false,"reason":"registration not successful (status=…)"}` | Non-success `status`. | No |
| 500 | `{"success":false,"reason":"Internal server error"}` | Temporary failure on our side. | **Yes**, with backoff — retries can never double count. |

## 4. Security

- In production the secret must be configured in Admin → Settings. The development
  defaults (`your-postback-secret-key-for-dev`, `pw_secret_changeme`) are published in
  this repository and are **always rejected in production**.
- Secrets are compared in constant time; stray whitespace is ignored.
- Every callback — credited, duplicate or rejected — is written to an audit log
  (`ConversionEvent` table). Rejected callbacks are listed in Admin → Conversions →
  Rejected callbacks, and the latest 25 in Admin → Settings.

## 5. Troubleshooting

Check Admin → Conversions → Rejected callbacks first; each row shows the reason, the
code/uid/click_id received, and a masked preview of the secret that was sent.

- `Invalid secret` — the secret PaisaWin sends differs from Admin → Settings, or the
  setting still holds a public default.
- `link not found` — PaisaWin is not sending back the exact `ref` value from the landing URL.
- `duplicate` — expected on retries; the first callback for that `uid` was already counted.
- Nothing listed at all — PaisaWin is not calling `/api/postback`.
