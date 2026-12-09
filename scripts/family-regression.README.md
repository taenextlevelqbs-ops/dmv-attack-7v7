# Synthetic family regression

Run `npm run test:browser` from a checkout containing no dotenv files. It starts Next.js and a synthetic provider on loopback. The provider uses fabricated identities and in-memory data. Email is captured locally, live Stripe keys are absent, and the child process receives an explicit environment allowlist. GitHub CI runs the browser suite in a loopback-only network namespace.

The family suite covers delivery rejection and retry, duplicate-request suppression, expired and reused setup tokens, password confirmation and sign-in, sibling visibility, jersey save and reload, and staff visibility and permissions. It exercises real Next.js pages and server actions against a provider double. It does not verify hosted Supabase authentication, real email deliverability or production data.
