# Third-party notices

Social and Newsletters are separate programs. Commune.town does not copy their source into its own tree, does not modify files inside the submodule checkouts, and talks to them only over their HTTP ports. Their license files stay in the submodules.

Customizations for this repository are the compose overrides, env examples, and launchers under `stack/overrides/` and `scripts/`. Those files are outside the upstream trees.

## Social

| | |
| --- | --- |
| In this repository | `stack/social` |
| Upstream | https://github.com/gitroomhq/postiz-app |
| Pinned release | `v2.26.0` (see `stack/versions.env` if this line is older) |
| Container image | `ghcr.io/gitroomhq/postiz-app:v2.26.0` |
| License | GNU Affero General Public License v3.0 only |
| License text | `stack/social/LICENSE` |

The submodule also contains its own `README.md`, `CODE_OF_CONDUCT.md`, `CONTRIBUTING.md`, `SECURITY.md`, `ICLA.md`, and `CCLA.md`. Those notices are upstream and are left unchanged.

Running Social uses the container images declared by the upstream compose file (Postgres, Redis, Temporal, Elasticsearch) plus the pinned Social image. This repository does not vendor those images.

## Newsletters

| | |
| --- | --- |
| In this repository | `stack/newsletters` |
| Upstream | https://github.com/pentacent/keila |
| Pinned release | `0.40.2` (see `stack/versions.env` if this line is older) |
| Container image | `pentacent/keila:0.40.2` |
| License | GNU Affero General Public License v3.0 or later |
| License text | `stack/newsletters/LICENSE.md` |

Upstream states that the Keila logo and the files in the `extra/` directory of that repository are not covered by the AGPL. See `stack/newsletters/extra/README.md` and the license section of `stack/newsletters/README.md`.

The Newsletters service in this stack uses its own Postgres container and, for local mail, Mailpit.

## Local mailbox (development only)

| | |
| --- | --- |
| Image | `axllent/mailpit:v1.34.0` |
| Upstream | https://github.com/axllent/mailpit |
| License | MIT |
| Copyright | Copyright (c) 2022 Ralph Slooten (see the image's upstream LICENSE) |

Mailpit is not vendored. The override file pulls the image so local Newsletters mail is captured on this computer and is not delivered. It is not part of the Social or Newsletters submodules.

## Source for network users

The AGPL requires that people who interact with a modified copy of an AGPL program over a network can receive that program's source. The copies pinned here are unmodified upstream releases. Their complete source is the corresponding submodule checkout and the upstream repository at the pinned tag. If you modify Social or Newsletters, do that outside this repository's "do not edit the submodule" rule only if you also comply with the AGPL for the program you changed, and keep this notice accurate.
