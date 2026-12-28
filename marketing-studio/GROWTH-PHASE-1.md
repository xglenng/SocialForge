# Growth engine implementation plan

## Repository audit

The Render Node service in server.mjs resolves the workspace from the existing signed session and enforces billing before workspace routes. campaign-store.mjs creates PostgreSQL schema idempotently and scopes content, media, OAuth associations, credits, and publishing records by workspace. Existing Instagram and Facebook adapters handle immediate and scheduled publishing. TikTok has a separate Direct Post review workflow. Auto Posting generates weekly draft slots through a workspace lock and unique week record. The campaign generator and post composer use OpenAI and the existing workspace credit reservation. Runway media jobs and the approval calendar already exist. Connections hold encrypted credentials on the server. Paid ads already have a separate Meta account picker and delivery controls.

## Phases

1. Extend the current campaign generator with workspace objectives, audience and a configurable content mix. Surface observed publishing activity and reuse the approval calendar and scheduled publisher. Add durable publishing retry state. Follow with per-platform performance reads and explicit policy-controlled automation.
2. Add licensed prospect providers, provenance, deduplication, approval-only outreach drafts, and a tenant-scoped CRM.
3. Add verified engagement webhooks, consent and platform-window checks, triage, human escalation, and approved responses.
4. Add consent-aware first-party conversion tracking and attribution. Recommend experiments only after sufficient data is collected.
5. Reuse Meta authorization and add audited spend controls, recommendations, emergency pause, and explicit launch authorization.

## Phase 1 database design

Use a workspace-keyed growth strategy record, accessed only through the authenticated workspace. Store operating data in existing campaign and publishing tables. Record timestamps on the first successful Instagram and Facebook publish so time filters can use observed events. Historical rows with no timestamp remain in lifetime totals. Keep provider credentials in the existing encrypted connection records.

## Providers and activation

Keep the existing DATABASE_URL, workspace authentication, OPENAI_API_KEY, and existing Meta OAuth configuration. RUNWAYML_API_SECRET remains optional for finished video. Campaign drafting uses the published credit quote and incurs the same number of inference requests as the current campaign generator. This increment adds no scheduled AI calls or paid data feeds. Workload cost is the configured inference model and token volume plus any explicitly selected image or video generation and existing hosting. Measure actual cost by model, token usage and provider unit prices before estimating margins. No new secret or API entitlement is required for the publication activity report.

Meta account and post insights require the appropriate permissions for the login method, and Page insights require Page analysis access. Verify app review and authorization before exposing reach or engagement totals. TikTok Direct Post requires authorized video.publish and a successful audit for public visibility. The platform's export and consent flow remains required. LinkedIn requires app access to the appropriate Community Management product and approved scopes before activation.

- [Meta Insights APIs](https://developers.facebook.com/docs/insights/overview)
- [TikTok Content Posting API](https://developers.tiktok.com/docs/en/content-posting-api-overview/)
- [LinkedIn Community Management](https://learn.microsoft.com/en-us/linkedin/marketing/community-management/community-management-overview)

The first increment reports SocialForge-confirmed publications, dated activity, and scheduled attempts waiting on platforms or needing attention. Impressions, audience growth, engagement, and revenue are pending. Platform analytics and new operating modes require further work. The existing calendar remains the approval and publishing surface.


## Verification

Run `npm test` in marketing-studio. To verify migrations, publication timestamps, tenant isolation, and exclusive job claims against PostgreSQL, point `SOCIALFORGE_TEST_DATABASE_URL` at a disposable database and run `node test/growth-postgres.mjs`. Build the web app with `node worker/build.mjs`.

The scheduler leases each workspace, draft, platform, and schedule time in PostgreSQL. Transient failures back off for 15 minutes to one hour. A provider still processing a submission is polled every 30 seconds within the attempt cap. The Growth strategy page surfaces retries and items needing attention. Staff can review and reschedule them via the existing calendar.
