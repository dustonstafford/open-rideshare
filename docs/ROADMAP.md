# Roadmap

The first-run wizard is in [Setup wizard](SETUP_WIZARD.md). `npm run setup` opens it locally. Docker Compose is still open. The public quote server in `packages/operator-protocol` is the reference for each operator's discovery and quote routes.

## One-command operator deploy

An operator should be able to start the service with one command, using Docker Compose. The aim is less work to run a local service. The command is not specified yet. When it exists, it should bring up the app, Supabase or the same database and auth, and the routing pieces the operator chose for their region.

## See also

- [Setup wizard](SETUP_WIZARD.md)
- [Self-hosting](design/SELF_HOSTING.md)
- [Vision](VISION.md)
- [Decisions](DECISIONS.md)
