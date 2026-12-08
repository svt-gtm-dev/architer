# Contributing to Architer

Thank you for helping build the open-source AI-native data governance layer for B2B leads!

## Local Setup

```bash
git clone https://github.com/svt-gtm-dev/architer.git
cd architer
npm install
npm run typecheck
npm run build
npm test
```

## Adding a New Prospecting Platform Adapter

1. Add the platform entry (`id`, `name`, `category`, `tagline`, `aiFields`, `typicalPayloadKeys`, `samplePayload`) to `PROSPECTING_PLATFORMS` in `src/governance/source-adapters.ts`.
2. Verify `adaptVendorPayload` preserves all AI signals, icebreakers, and extra vendor fields inside `aiContext`.
3. Add unit tests in `tests/crm-adapters.test.ts` and an example payload under `examples/`.

## Adding or Extending a CRM Contract

1. Update `CrmTarget` in `src/types/architer.ts` and `crmTargetEnum` in `src/governance/schemas.ts`.
2. Add default field mappings and official Contact + Note API request builders in `src/governance/crm-builders.ts`.
3. Document the official API endpoints and association rules in `docs/crm-notes-api.md`.
4. Add unit tests in `tests/crm-adapters.test.ts`.

## Pull Request Checklist

- [ ] `npm run typecheck` passes with 0 errors
- [ ] `npm run build` compiles cleanly to `dist/`
- [ ] `npm test` passes 100%
- [ ] Zero secrets or `.architer/` vault files committed
