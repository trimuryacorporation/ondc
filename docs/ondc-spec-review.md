# ONDC RET11 B2C integration status

Reviewed on 2026-12-02 against ONDC-owned public resources. The project is pinned to B2C Retail v1.2.5 (`ONDC:RET11`) and Beckn core version 1.2.0. This is an implementation checkpoint, not evidence of participant onboarding, certification, or a successful live network order.

## Official version and protocol references

- ONDC's official developer profile lists B2C Retail 1.2.5 as latest and identifies RET11 as Food & Beverages. The detailed API contract and test scenarios are linked there as Google documents; their contents could not be inspected in this environment. Keep payload schemas gated on retrieving and validating those exact artifacts before expanding beyond discovery.
- The official Retail Developer Guide is version selectable and must be used with the selected B2C flow and test scenario.
- ONDC describes gateway requests as signed by the initiating participant and forwarded callbacks as requiring verification of both `Authorization` and `X-Gateway-Authorization`. The Node crypto utility is used for request signing and signature verification.
- Official pre-production gateway and registry endpoints are configured. ONDC states participants must be registered/onboarded, and end-to-end testing should be completed in its Workbench before production.
- City/state codes come from ONDC's official mapping. Do not treat telephone area codes or guesses as registry city codes. Populate `ONDC_CITY_CODES_JSON` only from the official city-code list for the applicable environment.

## Implemented in this repository

- Dynamic staff accounts persist in MongoDB. Super Admin can create Admin/Rider accounts and activate or disable them. Passwords are bcrypt hashes; login is role-checked and uses an HTTP-only session cookie.
- `POST /api/ondc/search` validates city, query, and GPS input, creates unique transaction/message IDs, signs a RET11 search request, and submits it to the selected official gateway.
- `POST /ondc/on_search` validates the protocol context, verifies originator and gateway signatures using keys looked up from the selected official registry, prevents duplicate callback processing, stores the callback/catalogue, then returns the Beckn ACK shape.
- `POST /ondc/on_subscribe` implements ONDC pre-production/production subscription challenge decryption using the environment's published ONDC X25519 public key and the participant's private encryption key. `GET /ondc-site-verification.html` signs the configured request ID for the registry's domain verification check.
- Search transactions and callbacks are stored in MongoDB with unique indexes. The customer UI only renders callback-provided catalogue data; it does not invent sellers or orders.
- Unsupported lifecycle callbacks are deliberately not acknowledged until their contract flows are implemented.

## Required before a real ONDC search can work

Set participant values issued during Trimurya's onboarding in `backend/.env`: subscriber ID, public HTTPS subscriber URL, unique key ID, signing private key, encryption private key, verification request ID, and verified city mapping. Publish the subscriber ID's site-verification path and route HTTPS `/ondc` traffic to this backend. Until these are deployed and registry-approved, the buyer API reports not-ready and no live request is sent. ONDC pre-production onboarding and participant whitelisting are external prerequisites.

## Not implemented or not certified

Search discovery and its callback plumbing are the current integration scope. Select, Init, Confirm, Status, Track, Cancel, Update, Support, Rating, payments, refund handling, and complete RET11 schema/test coverage are not claimed as implemented. The ONDC Workbench and official scenario tests must pass before calling this production-ready or enabling customer purchases.

## Official sources

- [ONDC official developer profile: latest B2C Retail versions, RET11, gateway/registry, city codes and Workbench](https://github.com/ONDC-Official/.github/blob/main/profile/README.md)
- [ONDC Retail Developer Guide](https://ondc-official.github.io/ONDC-RET-Specifications/)
- [ONDC signing and verification guide](https://github.com/ONDC-Official/developer-docs/blob/main/registry/signing-verification.md)
- [ONDC participant onboarding guide](https://github.com/ONDC-Official/developer-docs/blob/main/registry/Onboarding%20of%20Participants.md)
- [ONDC protocol Retail OpenAPI reference](https://github.com/ONDC-Official/ONDC-Protocol-Specs/blob/master/protocol-specifications/core/v0/api/retail-hyperlocal.yaml)
