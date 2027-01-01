# KHABSA PLUS (MyFatoorah)

## Rules
- Weekly 1.49 JOD, monthly 4.99 JOD (`src/shared/plus.ts`). Registered accounts only (guests see the plans and a "register" button).
- Every existing game stays free. A game becomes PLUS only by setting `plus: true` on it in `src/shared/games.ts`. Today no game has it.
- **The room host decides.** A room whose host has PLUS (`RoomView.plus`) can pick and start PLUS games, and every player in it plays, subscribed or not. The server checks this on `select-game` and again on `start`, because the host can change or a period can end in between.
- Cancel at any time. Renewals stop, and PLUS stays until the end of the paid period.

## Payments and trust
- The browser never sees the API key or the card. Checkout (`POST /api/plus/checkout`) creates the MyFatoorah invoice on the server and stores its `InvoiceId` with our payment row, then sends the player to MyFatoorah's own payment page.
- Activation happens only after a server-to-server `GetPaymentStatus` says `Paid` for an invoice we created. Nothing the callback URL or a webhook body says is trusted on its own. Renewal invoices are linked through `CustomerReference`, which MyFatoorah copies from the first payment, and `invoice_id` is unique, so a payment is never counted twice.
- `GET /api/plus/callback`: MyFatoorah sends the browser here with `paymentId`. The server verifies it, then redirects to `/plus?status=paid|pending|failed|unknown`.
- `POST /api/plus/webhook` (set it in the MyFatoorah portal, Webhook V2: payment status + recurring updates). It only triggers the same re-check. It works without the CSRF header because the payload itself grants nothing.
- A timer every 3 hours (`reconcile`) catches renewals that a missed webhook did not report, marks a recurring that failed all retries as `payment_failed`, and expires ended periods.
- History: `plus_payments` (first payment and each renewal, paid / failed). Statuses: `pending → active → canceled / payment_failed → expired`.

## Automatic renewal (Recurring)
MyFatoorah Recurring (`RecurringModel` on ExecutePayment, weekly or monthly, unlimited iterations, 3 retries) must be enabled on the merchant account by MyFatoorah. If the account does not have it, the API answers "Recurring is not enabled for your account". The server then creates a one-period payment instead (no auto-renewal, the player renews by hand), remembers that answer, and the page says so. **Admin → PLUS → "افحص التجديد التلقائي"** asks MyFatoorah directly, using one unpaid test invoice that is never charged.

Checked on MyFatoorah's public sandbox account: the key works and a test-card payment is verified end to end, but Recurring is **not enabled** there. Your own account's answer only comes from your key.

## Configuration (Render → Environment; never in the code)
| Variable | Value |
| --- | --- |
| `MYFATOORAH_API_KEY` | your key (test key first) |
| `MYFATOORAH_API_BASE` | `https://apitest.myfatoorah.com` (test, default) or your live base, e.g. `https://api.myfatoorah.com` |
| `MYFATOORAH_CURRENCY` | `JOD` (the sandbox is KWD) |
| `MYFATOORAH_PAYMENT_METHOD_ID` | `2` (VISA/MASTER; must support Recurring on your account) |
| `PLUS_SALES_ENABLED` | `false` until you are ready to sell, then `true` |

## Tests
- `tests/plus.test.ts`: the service against a fake MyFatoorah. Covers prices, verification, forged ids, idempotency, no-Recurring fallback, renewals, reconcile, failed retries, cancel and expiry.
- `tests/plusRooms.test.ts`: the room rule over the real socket server (the host's PLUS opens a PLUS game to guests, a non-PLUS host is refused), plus the API.
- `e2e/plus-myfatoorah.spec.ts`: opt-in run against the **real sandbox** with a test card: `MYFATOORAH_API_KEY=<test key> npx playwright test -c playwright.plus.config.ts`.
