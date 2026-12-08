# Self-hosting

An operator runs their own service. Sign-in is Supabase Auth. Email and Google are the defaults. Google uses an OAuth client that operator owns. Phone SMS sign-in needs a paid SMS provider. It is not a default.

The database, auth, and storage are Supabase. The software an operator runs themselves has no license fee. Hosted Supabase is a separate bill. On the [pricing page](https://supabase.com/pricing), checked 2026-12-08, the hosted free plan includes a 500 MB database per project, and a free project can be paused after a week of inactivity. Hosted Pro starts at $25 a month. Those are hosted prices, not a claim that a hosted plan is free. The pausing note is also in the [free-project pausing guide](https://supabase.com/docs/guides/platform/free-project-pausing).

A scheduled ride reminder is a database job. On Supabase that job can be pg_cron. Another Postgres can use the same kind of scheduled job. The job sends a web push and then deletes the saved trip. It does not add a fare line. See [Rider flow](RIDER_FLOW.md).

The operator dashboard has no live network map. It shows aggregates. See [Operator signals](OPERATOR_SIGNALS.md).

Each operator white-labels the app, wraps it with Capacitor, and publishes their own store apps. The code stays ready for that wrap. The project does not publish one global app. Driver background GPS is web-only for now. Where that build cannot read a background position, the route estimate fills the miles and minutes.

A one-command deploy is a roadmap goal. See [Roadmap](../ROADMAP.md).

## See also

- [Driver records](DRIVER_DATA.md) — the records sign-in attaches to
- [Payments](PAYMENTS.md) — the payment operations
- [Routing](ROUTING.md) — the map and geocoder the operator runs
- [Open questions](../OPEN_QUESTIONS.md) — question 7
- [Decisions](../DECISIONS.md)
