# Steering AI Observatory

The Steering AI Observatory maps who funds, builds and governs Europe's AI
infrastructure. It has an interactive network and timeline of the entities
involved, and essays that explain what the data shows. The site is built
with SvelteKit and published as static files at
[steering-ai.openfuture.eu](https://steering-ai.openfuture.eu).

## Before you begin

- Install Node.js 24 or later.
- Install pnpm 11.

## Run the site locally

1. Install the dependencies:

   ```bash
   pnpm install
   ```

2. Start the development server:

   ```bash
   pnpm dev
   ```

   The site runs at `http://localhost:5173`.

3. Check types and Svelte components before you commit:

   ```bash
   pnpm check
   ```

## Update the dataset

The network and the timeline read two files in `src/lib/data/`. Don't edit
these files by hand. Import them from the source workbooks instead.

- To import the main workbook from an `.xlsx` file or a Google Sheet, run
  the following command:

  ```bash
  pnpm data -- WORKBOOK
  ```

  Replace `WORKBOOK` with the path to the `.xlsx` file, or with the ID or URL
  of a Google Sheet. Anyone with the link must be able to view the Sheet.
  The command writes `src/lib/data/workbook.json`.

- To import the timeline themes, run the following command:

  ```bash
  pnpm themes -- THEMES_WORKBOOK
  ```

  Replace `THEMES_WORKBOOK` with the path to the themes `.xlsx` file. The
  command writes `src/lib/data/themes.json`.

## Edit content

Editors don't need a local copy of the site. Both editing tools sign in with
a GitHub token and save each change as a commit to `main`.

- **CMS** (`/admin`): Edit the home page, the about page, the essays and the
  site settings. The configuration is in `static/admin/config.yml`.
- **Studio** (`/studio`): Edit the entities and relationships in the
  dataset, and preview the map before you save.

## Deploy

Every commit to `main` runs the deploy workflow in
`.github/workflows/deploy.yml`. The workflow builds the site and copies it
to the web server over SFTP. The workflow reads the server details from
these repository secrets:

| Secret | Value |
| --- | --- |
| `DEPLOY_HOST` | The server's hostname. |
| `DEPLOY_PORT` | The SSH port. Defaults to 22. |
| `DEPLOY_USER` | The SFTP user. |
| `DEPLOY_PATH` | The site's folder on the server. |
| `DEPLOY_SSH_KEY` | The private key for the SFTP user. |
| `DEPLOY_KNOWN_HOSTS` | The server's entry for `~/.ssh/known_hosts`. |

**Caution:** The deploy deletes any file in `DEPLOY_PATH` that the build
doesn't produce. Set `DEPLOY_PATH` to a folder that holds only this site.

To build the site locally, run `pnpm build`. Set `SITE_URL` to the site's
public address so that share cards use absolute links. The output is in
`build/`.
