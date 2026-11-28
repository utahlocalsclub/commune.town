# Repository layout

Commune.town is the public snapshot of the app. Social and Newsletters are separate programs pinned into this repository as git submodules. Commune.town calls them Social and Newsletters. Their upstream names and licenses are recorded in [THIRD_PARTY/NOTICE.md](THIRD_PARTY/NOTICE.md). Nothing inside the submodule directories is a Commune.town customization.

## Tree

```
commune.town/
  src/                          React frontend
  base44/                       Base44 entities, functions, workflows, agents
  scripts/
    check-update.mjs            Compares package.json with GitHub Releases
    stack.ps1                   Windows launcher
    stack.sh                    macOS and Linux launcher
    stack.mjs                   Shared start/stop/config implementation
    stack-env.mjs               Writes .env files from examples
    stack-release-check.mjs     Compares pins with upstream stable releases
    prepare-release.mjs         Chooses the next Commune.town release tag
  stack/
    versions.env                Pinned tags and container image names
    social/                     Social submodule (do not edit)
    newsletters/                Newsletters submodule (do not edit)
    overrides/
      social/                   Compose override and .env.example
      newsletters/              Compose override and .env.example
  .github/workflows/
    test.yml                    Lint, tests, build, compose config, smoke start
    stack-updates.yml           Opens a pull request when a stable release is newer
    release.yml                 Tags and publishes a GitHub Release (disabled)
  THIRD_PARTY/NOTICE.md
  LAYOUT.md
  README.md
```

`stack/social` and `stack/newsletters` are gitlinks. A GitHub source ZIP does not contain their files. Clone with git and let the launcher run `git submodule update --init`. Do not pass `--recursive`: Social's own nested submodule uses an SSH URL and is not needed to run the published container image.

## How the wrapper works

Customizations live only under `stack/overrides/` and `scripts/`.

| Service | Upstream compose | Override | On this computer |
| --- | --- | --- | --- |
| Social | `stack/social/docker-compose.yaml` | `stack/overrides/social/docker-compose.override.yaml` | App `127.0.0.1:4010`, job console `127.0.0.1:4011` |
| Newsletters | `stack/newsletters/ops/docker-compose.yml` | `stack/overrides/newsletters/docker-compose.override.yaml` | App `127.0.0.1:4000`, its own Postgres (not published on the host), mailbox viewer `127.0.0.1:8025`, SMTP `127.0.0.1:1025` |

The launcher runs `docker compose` with the upstream file first and the override second. Compose v2.24 or newer is required (`!override` and `!reset`). The Newsletters override drops the upstream image build and uses the pinned image from `stack/versions.env`.

`.env.example` files contain placeholders only. The launcher copies them to ignored `.env` files and replaces `replace-with-generated-secret` with a random value per key. It does not overwrite a value you have already set. Database passwords are applied the first time Postgres creates its volume. Changing a password later does not change an existing volume.

Branding is limited to settings those projects already support:

- Social: `SOCIAL_PUBLIC_URL`, and the optional sign-in label `SOCIAL_OAUTH_DISPLAY_NAME` / `SOCIAL_OAUTH_LOGO_URL`. There is no supported setting that renames the product.
- Newsletters: `NEWSLETTERS_URL_HOST`, `NEWSLETTERS_URL_PORT`, and `NEWSLETTERS_URL_SCHEMA`, which control the links it generates.

The in-app **Social Media** page (`/social`) is the existing composer inside Commune.town. **Social** (`/stack/social`) and **Newsletters** (`/stack/newsletters`) are the bundled services.

## Base44 and localhost

The frontend can open `127.0.0.1` in your browser. The backend that ships in `base44/` runs on Base44 cloud, and that cloud cannot connect to your computer. Set `SOCIAL_PUBLIC_URL` and `NEWSLETTERS_URL_HOST` to a public hostname (a tunnel or a VPS) before the hosted app can call Social or Newsletters. Put the same public addresses in `VITE_SOCIAL_URL` and `VITE_NEWSLETTERS_URL` in `.env.local`.

## Starting and stopping

Windows:

```powershell
powershell -ExecutionPolicy Bypass -File scripts\stack.ps1 up
powershell -ExecutionPolicy Bypass -File scripts\stack.ps1 status
powershell -ExecutionPolicy Bypass -File scripts\stack.ps1 down
```

macOS and Linux:

```bash
bash scripts/stack.sh up
bash scripts/stack.sh status
bash scripts/stack.sh down
```

`up` checks that Docker is running, initializes the two submodules, creates env files, starts both services, and starts the Vite frontend on `127.0.0.1:5173`. `down` stops the frontend and the containers. It does not delete database volumes.

`node scripts/stack.mjs config` renders both compose projects and checks the loopback bindings. It does not start containers.

## How updates flow

`stack/versions.env` is the pin. It records the stable tag and the container image for Social and Newsletters.

The **Stack updates** workflow (`.github/workflows/stack-updates.yml`) runs every Monday and can be run by hand. It reads GitHub Releases for the two upstream repositories, skips drafts, prereleases, and tags that are not `MAJOR.MINOR.PATCH` (an optional leading `v` is allowed), and keeps the tag style already in `versions.env` when both `v1.2.3` and `1.2.3` exist.

When a newer stable release exists, the workflow checks that tag out in the submodule, rewrites the matching lines in `stack/versions.env`, pushes branch `stack-updates/social-<tag>-newsletters-<tag>`, and opens a pull request. It does not change files inside the submodule trees beyond moving the pin.

**Test** (`.github/workflows/test.yml`) runs on pull requests and on pushes to `main`:

- actionlint on the workflow files
- eslint on `src/pages/StackService.jsx` (the full `npm run lint` run still reports pre-existing unused imports in the snapshot, so the workflow does not fail the stack on those)
- `npm test` (the medical-content classifier plus the stack self-tests) and `npm run build`
- `node scripts/stack.mjs config`
- a start-and-stop of Newsletters (Postgres, the app, and the local mailbox)

Merge the update pull request after Test is green. That updates `main`. It does not by itself publish a Commune.town release.

A pull request opened with the default `GITHUB_TOKEN` does not start other workflows. Set the repository secret `STACK_UPDATE_TOKEN` to a fine-grained personal access token that can write contents and pull requests and that has the Actions workflow permission, if Test should start on those automated pull requests without a manual re-run.

## How to enable releases later

`npm run check-update` reads `package.json` `version` and `GET /repos/utahlocalsclub/commune.town/releases/latest`. It treats the release tag as newer only when the numeric `MAJOR.MINOR.PATCH` (ignoring a leading `v`) is greater. The release must be the GitHub "latest" release, so it must not be a draft or a prerelease, and the tag must look like `v0.2.0`. After a git user pulls, `package.json` on that tag has to carry the same version or the check stays noisy.

The **Release** workflow (`.github/workflows/release.yml`) is the step that would do that. It is off. It runs after Test succeeds on `main`, and it can be run by hand. The publish job does not run unless all of the following are true:

1. Repository variable `RELEASE_ENABLED` is exactly `true`. It is unset today, and an unset variable does not publish.
2. For a manual run, the input `confirm` is the word `publish`.
3. GitHub environment `commune-release` approves the job.

Create the environment and add required reviewers **before** setting the variable. GitHub creates an environment with no reviewers the first time a job names it, and a job with no protection rules does not wait. Order:

1. In the repository, open Settings, then Environments, and create `commune-release`.
2. Add yourself (or the people who may publish) as required reviewers.
3. Optionally set secret `RELEASE_TOKEN` to a token that can push to `main` and push tags, if branch protection blocks the default Actions token.
4. Set the repository variable `RELEASE_ENABLED` to `true`.
5. Let Test pass on `main`, or run Release by hand and type `publish`. Approve the waiting `commune-release` deployment.

The workflow then tags `vX.Y.Z`. If that version is already the latest GitHub Release, it bumps the patch number in `package.json`, commits it with `[skip ci]` so the release does not loop, and publishes that tag. If no release exists yet, it publishes the version already in `package.json` and does not bump. `check-update` keeps working because the tag and `package.json` use the same three-part version.

Turning the variable back to anything other than `true`, or deleting it, disables publishing again. This repository's automation does not merge pull requests, push tags, or create releases while the variable is unset.
