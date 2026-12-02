# Deployment preparation

Phase 1 records the intended VPS baseline; it does not deploy anything.

## Planned request path

```text
Internet → Nginx :443 (TLS) → React/Vite static build
                            └→ Express API :4000
```

The production API should only be reachable through Nginx or private networking. MongoDB and secret storage should not be exposed publicly. Keep development, staging/pre-production and production credentials and ONDC participant configuration separate. Serve the built React assets from Nginx or a static hosting layer; Vite's dev server is for local development only.

## Before provisioning

- Select an Ubuntu LTS VPS and configure DNS A/AAAA records.
- Create a non-root deployment user and install SSH public-key access.
- Confirm the provider firewall and SSH port before enabling host firewall rules.
- Decide backup retention, monitoring, log retention and secret-management approach.
- Keep ONDC private keys outside the repository and outside browser-delivered assets.

The concrete Nginx site, TLS issuance, process manager, database backup and release procedures will be written when production deployment is in scope and the domain/VPS details are known.
