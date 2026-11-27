# Commune.town

Commune.town is an all-in-one sales enablement app: CRM (contacts, companies, pipelines, deals), call lists, activities and meetings, slide decks with viewer tracking, landing pages, email workflows, social posting, reviews, and an AI "workforce" (Naomi and other assistants).

This repository is the public source snapshot. It contains **no customer data**: every business name, email, phone number, address, and app ID tied to the live site has been replaced with placeholders such as `owner@example.com`, `app.example.com`, and `YOUR_..._CONNECTOR_ID`.

## Important: this app runs on Base44

Commune.town is built on the [Base44](https://base44.com) platform. It is **not a standalone server**:

- The frontend (`src/`) uses `@base44/sdk` for login, data, files, and AI calls.
- The backend lives in `base44/`: data models (`entities/`), serverless functions (`functions/`, Deno), scheduled workflows (`workflows/`), AI agents (`agents/`), and connector settings (`connectors/`).

To run your own copy you need your own Base44 account and app. Connectors (Gmail, Google Calendar, Facebook Pages, and so on) must be connected in your own Base44 app, and their IDs go where you see `YOUR_..._CONNECTOR_ID`.

## Install and run

Prerequisites: Node.js 20 or newer, and a Base44 app.

```bash
git clone https://github.com/utahlocalsclub/commune.town.git
cd commune.town
npm install
cp .env.example .env.local   # then fill in your Base44 app ID and URL
npm run dev
```

Before using admin features, replace `owner@example.com` with your own admin email (search the code for it).

## Getting updates

New versions are published as [GitHub Releases](https://github.com/utahlocalsclub/commune.town/releases) with version tags like `v0.2.0`.

- **Check for an update:** `npm run check-update`
- **If you cloned with git:** `git pull && npm install`
- **If you downloaded a ZIP:** download the latest release ZIP and copy your `.env.local` across.
- **Get notified:** on GitHub, click **Watch -> Custom -> Releases**.

## License

No license has been chosen yet. Until a `LICENSE` file is added, you may view and download the code, but no rights to reuse, modify, or redistribute it are granted.
