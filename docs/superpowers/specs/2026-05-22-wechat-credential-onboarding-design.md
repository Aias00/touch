# WeChat Credential Onboarding Design

## Goal

Provide a customer-facing way for SaaS users to obtain and save WeChat enhanced-data credentials without requiring them to understand packet capture internals.

## Customer Flow

1. User signs in to the SaaS and binds a WeChat backend session.
2. User binds one or more target public accounts.
3. On the target account page, the product recommends the local helper flow.
4. User downloads and starts the local helper on their own device.
5. The SaaS page connects to the helper over loopback WSS and shows connection status.
6. User opens one article from the target public account in desktop WeChat.
7. The helper captures the credential locally and pushes it to the SaaS page.
8. The user confirms import, and the credential is stored encrypted for `user + fakeid`.
9. When the credential expires, the UI prompts the user to reopen an article to refresh it.

## UX Structure

- Recommended path: local helper auto-import card with step-by-step instructions.
- Health status: disconnected, connecting, connected, or error.
- Captured credentials list: recent local captures only.
- Saved state: bound-account table shows whether a credential has been saved, its source, and update time.
- Fallback path: manual JSON paste remains available but is visually secondary.

## Helper -> SaaS Pairing Protocol

### Phase 1: Same-device loopback

- Page connects to `wss://127.0.0.1:65001`.
- Helper pushes an array of exporter-compatible credential records.
- Page validates and imports a selected record through `/api/wechat-export/credentials`.
- Scope: same browser and same device only.

### Phase 2: Customer pairing protocol

Use a short-lived SaaS-issued pairing session so a helper can authenticate to the user's current page without a local loopback requirement.

Entities:

- `pairing_session_id`
- `pairing_token` single-use and short-lived
- `user_id`
- `device_id`
- `expires_at`

Suggested flow:

1. Page requests `POST /api/wechat-export/helper/pairings`.
2. Server returns:
   - `pairing_session_id`
   - `pairing_token`
   - `expires_at`
   - optional short code or QR payload
3. Helper starts and receives the pairing token through deep link, pasted code, or QR.
4. Helper posts `POST /api/wechat-export/helper/pairings/{id}/attach` with:
   - `pairing_token`
   - `device_id`
   - `helper_version`
   - optional local metadata
5. Server marks the pairing attached and opens a server channel for progress updates.
6. Helper uploads captured credential payloads to:
   - `POST /api/wechat-export/helper/pairings/{id}/captures`
7. Server validates structure, maps to `user + fakeid`, stores encrypted payload, and returns capture summaries.
8. Page subscribes to pairing status and shows newly captured credentials as import-ready or auto-imported.

## Security Requirements

- Pairing token TTL should be 5 to 10 minutes.
- Pairing token must be single-use.
- Helper capture upload is only allowed after successful attach.
- Credentials are encrypted at rest server-side.
- Credentials are always scoped to the authenticated SaaS user and chosen `fakeid`.
- Helper uploads must never be globally reusable across users.

## Failure Handling

- Helper offline: show download or start instructions and a retry action.
- Loopback WSS TLS failure: show certificate trust guidance.
- Capture received for unknown fakeid: allow manual mapping before save.
- Expired credential: mark the saved credential stale and prompt refresh.

## Implementation Direction For Current Repo

- Update the accounts page to present the helper flow as a guided onboarding card.
- Keep the manual JSON form as a clearly labeled fallback.
- Keep current loopback WSS integration for phase 1.
- Document the phase 2 pairing protocol now, but do not implement the server pairing endpoints in this pass.
