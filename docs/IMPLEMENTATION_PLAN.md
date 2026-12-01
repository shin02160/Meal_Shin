# Codex implementation plan

## Phase 0 — repository inspection
Identify framework, deployment, styling, test framework, existing environment configuration and Notion integration. Report conflicts; do not overwrite unrelated app functionality.

## Phase 1 — server integration
Implement typed Notion adapter, schema mapping, KST date boundaries, allowlist projection and image strategy. Add mock tests proving private meals and private notes cannot leak.

## Phase 2 — authentication
Implement high-entropy secret link exchange, revocable server session, middleware/API guards, no-store headers and rate limiting. Add tests for revoked/expired tokens.

## Phase 3 — review persistence
Implement read + atomic upsert by date with persistent lock/key mapping, duplicate conflict handling and Notion error recovery. Add concurrent save tests.

## Phase 4 — instructor UI
Build responsive date navigation, meal cards, photo gallery, daily feedback textarea and save/edit status. Follow `design/DESIGN_SYSTEM.md` and `design/prototype.html`. No meal creation controls.

## Phase 5 — verification and handoff
Run typecheck, lint, unit, integration (with test data), accessibility and iPhone Safari smoke tests. Provide screenshots, known limitations, env var setup, token rotation procedure and deployment checklist.

## Done when
All mandatory acceptance cases pass; no secrets/private meal data in browser or logs; shared-only query enforced server-side; review updates do not duplicate; mobile layout usable; deployment setup documented. If real Notion access is unavailable, report unverified integration and do not claim end-to-end completion.

## Current integrated requirements

Use [Meal Note Phase B v2.0](Meal_Note_Phase_B_Codex_Spec_v2.md) as the current integrated B-01–B-10 requirements. Earlier B-stage reports are historical evidence. The previously approved confirmed-state + valid-confirmation-date policy remains the report publication authorization rule; original meal/media permissions remain separate.

The follow-up implementation of B-05/B-06 follows [evaluation synchronization and period fingerprint decisions](EVALUATION_SYNC_AND_PERIOD_FINGERPRINT.md). It never backfills existing records during reads or deployment.

Analysis v3 adds B-11 and D-01–D-10 to v2.0; it does not replace v2.0. See the [supplied v3 specification](Meal_Note_Analysis_Design_Codex_Spec_v3.md), [actual Editorial token mapping](../design/ANALYSIS_V3.md), and [QA report](../qa/analysis-v3-2026-11-30.md).
