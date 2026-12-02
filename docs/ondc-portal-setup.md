# Trimurya ONDC Pre-Production Subscription

## Screenshot review

The portal screenshot shows subscriber ID `www.trimuryacorporation.in`, a callback/subscriber URL ending in `/ondc`, and the selected domain `P2P - ONDC:LOG10`. LOG10 is Logistics. Trimurya's food Buyer App needs the B2C Retail Food & Beverages domain `ONDC:RET11` and Buyer App participant role. Do not submit the subscription while LOG10 is selected for this food app.

Keep the current subscriber ID if it is the intended Trimurya domain; ONDC says subscriber ID is immutable for an existing subscription. Select the B2C Retail RET11 domain in the domain picker. Select Multiple Cities and list only the cities Trimurya will initially serve if those cities are available in the portal's official list; otherwise use the coverage option that matches the actual launch plan.

The checkbox `Generate new key pair` replaces the subscription's existing signing and encryption keys. Keep it selected only if replacing those keys is intended. Save the new signing and encryption private keys securely; never paste them into ChatGPT, screenshots, frontend files, or source control. If another active subscription depends on the current pair, do not replace it without planning its key rotation.

## Required public endpoints

ONDC's onboarding guide requires a valid public FQDN and SSL certificate. With callback URL `/ondc`, this app serves:

- `https://www.trimuryacorporation.in/ondc-site-verification.html` — registry verifies the signed request ID.
- `https://www.trimuryacorporation.in/ondc/on_subscribe` — registry sends the encrypted subscription challenge.
- `https://www.trimuryacorporation.in/ondc/on_search` — network search callback.

The local CMD server is not public. Before submitting the portal form, DNS and HTTPS on the domain must route these paths through Nginx to the Express API, and the verification file must return a valid signed request ID.

## Backend environment values

After the portal has registered the RET11 Buyer App and issued its values, configure these only in the ignored `backend/.env` file:

```env
ONDC_ENV=preprod
ONDC_SUBSCRIBER_ID=www.trimuryacorporation.in
ONDC_SUBSCRIBER_URL=https://www.trimuryacorporation.in/ondc
ONDC_UNIQUE_KEY_ID=<portal-issued unique key ID>
ONDC_SIGNING_PRIVATE_KEY=<portal-issued signing private key>
ONDC_ENCRYPTION_PRIVATE_KEY=<portal-issued encryption private key>
ONDC_VERIFICATION_REQUEST_ID=<request ID signed for domain verification>
ONDC_CITY_CODES_JSON=<JSON mapping using ONDC's official city codes>
```

The exact subscriber URL and request ID must match the portal/onboarding flow. The application implements the registry challenge and site-verification endpoints, but registry approval and live network access still require the public domain, keys, correct RET11 subscription, and ONDC pre-production whitelisting.

## Official references

- [ONDC participant onboarding guide](https://github.com/ONDC-Official/developer-docs/blob/main/registry/Onboarding%20of%20Participants.md)
- [ONDC official profile: RET11 and B2C Retail version](https://github.com/ONDC-Official/.github/blob/main/profile/README.md)
- [ONDC Node subscription reference implementation](https://github.com/ONDC-Official/reference-implementations/blob/main/utilities/on_subscibe-service/node/index.js)
