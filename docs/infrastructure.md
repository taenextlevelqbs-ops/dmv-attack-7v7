# DMV Attack infrastructure and release runbook

Production remains on Vercel. Automated checks use synthetic records and no production credentials. The CI delivery artifact is a checksummed Docker image for isolated verification.

| Phase | Implementation | Release gate |
| --- | --- | --- |
| Production baseline | Read-only public routes and Vercel deployment status | Recheck before and after an approved release |
| Isolated tests | Playwright, a loopback provider double, in-memory PGlite, credential allowlist and CI network isolation | Pass the browser suite and separately verify provider integration in staging |
| CI/CD | Unit tests, lint, browser tests, dependency audit, Terraform validation and tested image artifact | Require the check jobs before merging and approve the production rollout |
| Docker | Multi-stage standalone build and non-root runtime | Build and smoke-test the image in CI |
| Terraform | Separate Vercel staging project with mocked plan and destroy protection | Agree on a dedicated staging state backend and apply with staging-only access |
| Security | Dependency advisory remediation on the branch and read-only Supabase advisor review | Verify database policy and auth changes in staging before approving production changes |
| Monitoring | GET-only route checks and existing hourly DMV Attack Health Watch | Confirm the scheduled workflow after it lands and verify notifications |
| Admin | Staff-only site operations page and public liveness links | Verify anonymous, parent, staff and owner access in synthetic tests |

## Run locally

- Use Node 24 and a clean checkout with no dotenv files.
- Run `npm ci`, `npm test`, `npm run lint` and `npm audit`.
- Install Playwright Chromium with `npx playwright install chromium`. Run `npm run test:browser` where loopback networking is available. CI runs the suite in an isolated Linux network namespace.
- Run `docker build -t dmv-attack-fixture .` and start the image with `docker run --rm --network none dmv-attack-fixture`. In a separate terminal, use `docker exec` to check `http://127.0.0.1:3000/api/status` from inside the container. The image uses synthetic provider settings.
- Run `terraform -chdir=infra/staging init -backend=false`, `terraform -chdir=infra/staging validate` and `terraform -chdir=infra/staging test`. The mocked test needs a provider download and uses no Vercel API credentials.
- Run `node scripts/site-health.mjs` for public liveness. The check sends only GET requests and reports HTTP status, response contract and elapsed time.

## Staging and production release

1. Use a dedicated Vercel project and Supabase staging project with fabricated records. Configure staging-only mail capture, Stripe test mode and dedicated webhooks. Keep provider secrets in the staging platform's secret store and out of Terraform state, source control, build args and logs.
2. Run a staging Terraform plan and confirm that it contains only the isolated project. Verify the expected state backend before any apply. The module intentionally has no Git link, production domains or environment variables. Reconcile the staging schema with the deployed migration history before importing a schema-only baseline. The repository migration directory is incremental and does not reproduce the full hosted schema from an empty database.
3. Verify the app through the staging provider with synthetic family sign-in, password, siblings, jersey persistence, staff access, test payment and webhook flows. The Docker artifact and provider double do not certify hosted integrations.
4. After the checks are green, enforce required GitHub checks for `main` with a separate approval if the setting changes production release behavior. Record the known-good Vercel deployment and the exact candidate commit. Get explicit permission before any production merge, promotion, migration or configuration change that could affect live traffic.
5. After an approved rollout, check the public routes, the Vercel production deployment and recent error rates. Watch the existing health monitor. If error rates or availability regress, stop the rollout and use Vercel Instant Rollback to the recorded known-good deployment. Database changes need their own compatible rollback decision.

## Security review

- The baseline Next.js release and development lockfile dependencies had npm audit findings. This branch updates Next.js, its ESLint config and affected transitive dependencies. Audit the lockfile from a clean install before releasing.
- Supabase reported one informational finding for RLS enabled with no policy, two warnings about security-definer function execution privileges, and one warning for leaked-password protection. Review the role grants against real caller requirements in staging before changing database privileges. Evaluate leaked-password protection and reset behavior with synthetic identities before enabling it.
- The existing family demo paths share the family-access module with live auth. Review the retirement and credential lifecycle with the account owners before removing those paths.
- Public liveness does not measure email, payment or database availability. The staff operations page reports the current render and release metadata.
