# ![Flowmation](.github/flowmation-banner.svg)

Flowmation is a visual workflow automation app for connecting apps, APIs, and databases. Build workflows in the browser and run them on your own machine or server with Docker.

[Website](https://flowmation.tech) · [Self-host](#self-host-with-docker) · [Templates](https://flowmation.tech/templates) · [Releases](https://github.com/Vedant-Vatare/flowmation/releases)

## Self-host with Docker

Review the [Terms of Use](https://flowmation.tech/terms) and [Privacy Policy](https://flowmation.tech/privacy) before deploying. You manage access, updates, secrets and backups. Workflows can change external accounts and incur charges even during tests.

Start Docker and run the installer. On Windows, use Git Bash.

```sh
curl -fsSL https://get.flowmation.tech | sh
```

The installer creates a `flowmation` folder and starts the stack. Follow the account setup instructions it prints, then [sign in on localhost:7654](http://localhost:7654/local/auth/login).

## Features

- **55+ built-in nodes** for triggers, app integrations, databases, and workflow logic. Connect Slack, Gmail, GitHub, Google Sheets, or any API through HTTP. 
- **100+ workflow templates** in the hosted library. Preview a workflow, copy it into your workspace, and connect your accounts. [Browse templates](https://flowmation.tech/templates)
- **Workflows import and export** for sharing workflows or moving them between instances. Reconnect credentials after importing.
- **Live execution and run history.** Test a workflow in the editor, watch each step run, and inspect its inputs, outputs, and errors afterward.

## Manage your instance

Run these commands from the instance directory.

```sh
docker compose ps
docker compose logs -f
docker compose stop
docker compose start
```

`docker compose down` removes the containers and preserves the named volumes. Adding `-v` deletes the PostgreSQL and Redis volumes.

### Upgrade

Back up PostgreSQL, Redis, and `.env`. Keep the original encryption key so Flowmation can decrypt saved credentials. Check the target release for Compose file changes, then set `FLOWMATION_IMAGE_TAG` to the new version in your existing `.env` and run:

```sh
docker compose pull
docker compose up --wait
```

Database migrations run automatically during startup.

### Reset a password

Replace `your-username` with the account name.

```sh
docker compose exec api node apps/server/dist/scripts/local-account.js reset-password your-username
```
