# Internship Tracker

A personal dashboard for reading the results of a daily automated internship search.
Plain HTML, CSS and vanilla JavaScript. No build step, no dependencies.

The page fetches `data/roles.json` on every visit and renders everything from it.
A scheduled job only has to commit a new version of that one file; Netlify redeploys
automatically and the next page load shows the new roles.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Page structure |
| `styles.css` | Styles, light and dark themes |
| `app.js` | Loads `data/roles.json`, renders cards, tabs, search, filters, sort |
| `data/roles.json` | The only data source |
| `netlify.toml` | Netlify config: no build, publish the repo root, security headers |
| `README.md` | This file |

## Run locally

`fetch` does not work from `file://`, so serve the folder:

```bash
cd internship-tracker
python3 -m http.server 8000
```

Then open http://localhost:8000.

## Push to GitHub

1. Create an empty repository on GitHub (no README, no .gitignore), for example `internship-tracker`.
   Make it **private** if you do not want your application list public on GitHub.
2. From this folder:

```bash
git init
git add .
git commit -m "Initial internship tracker"
git branch -M main
git remote add origin https://github.com/YOUR_USERNAME/internship-tracker.git
git push -u origin main
```

## Connect the repo to Netlify

**Netlify website**

1. Log in at https://app.netlify.com.
2. Add new site → Import an existing project → GitHub, then authorize and pick the repo.
3. Branch to deploy: `main`. Build command: leave empty. Publish directory: `.`
   (`netlify.toml` already sets this, so the defaults it shows are fine.)
4. Deploy. Every later push to `main`, including the scheduled job's commits, triggers a new deploy.

**Netlify CLI (alternative)**

```bash
npm install -g netlify-cli
netlify login
netlify init
```

Choose "Create & configure a new site" and accept the publish directory `.`. `netlify init`
links the GitHub repo so pushes deploy automatically.

Note: a Netlify site is public to anyone with the URL. The page sends `noindex` so search
engines skip it, but if you want a password, use Netlify's site protection (paid plans) or
keep the URL to yourself.

## Data contract for the scheduled job

The job must write valid JSON to `data/roles.json` and commit it to `main`.

```json
{
  "lastUpdated": "2026-12-02",
  "roles": [ { ...role... } ]
}
```

### Top level

| Field | Type | Notes |
| --- | --- | --- |
| `lastUpdated` | string, ISO date `YYYY-MM-DD` | Date of the run. Shown in the header. Roles whose `firstSeen` equals this date appear in the "New today" banner. A full timestamp is accepted; only the date part is compared. |
| `roles` | array | Every role ever tracked. Keep old roles and update their `status` instead of deleting them. |

### Each role

Write every field on every role. Use `""` for unknown text, `[]` for an empty list, `false` for unknown booleans.

| Field | Type | Notes |
| --- | --- | --- |
| `id` | string | **Required, unique and stable.** Never change it for an existing role. Browser "Mark as applied" state is keyed on it. Example: `anthropic_ai_pm_intern_2027`. |
| `title` | string | Role title. |
| `employer` | string | Company name. |
| `location` | string | City, state or region. |
| `workMode` | string | For example `Hybrid`, `Remote`, `On site`. |
| `term` | string | For example `Summer 2027`. |
| `officialLink` | string | Full `https://` URL to the official posting. Any other scheme is ignored. |
| `deadline` | string | ISO date `YYYY-MM-DD` when known (enables deadline sort and stale detection), otherwise text such as `Rolling` or `""`. |
| `freshnessEvidence` | string | Why we believe the posting is live. |
| `eligibilityCaveats` | string | Class year, work authorization, and similar. |
| `whyItBeatsTheBar` | string | The case for the role. |
| `comparisonDimensionsWon` | array of strings | Shown as chips. |
| `mainTradeoff` | string | The biggest downside. |
| `recommendation` | string | Exactly `Switch worthy` or `Potentially switch worthy`. |
| `status` | string | One of `new`, `surfaced`, `watchlist`, `applied`, `dismissed`, `closed`. |
| `firstSeen` | string, ISO date | Date the job first found the role. Set it to `lastUpdated` for roles found today. Never change it afterwards. |
| `lastChecked` | string, ISO date | Last date the job confirmed the posting. |
| `preferredLocation` | boolean | `true` for San Francisco, Bay Area, Southern California or New York City. |
| `notes` | string | Anything else. |
| `sample` | boolean, optional | Only for demo rows. Shows a "Sample data" badge. |

### How roles are grouped into tabs

| Tab | Rule |
| --- | --- |
| Switch worthy | status `new` or `surfaced`, recommendation `Switch worthy`, deadline not passed |
| Potentially switch worthy | status `new` or `surfaced`, any other recommendation, deadline not passed |
| Watchlist | status `watchlist`, deadline not passed |
| Applied | status `applied`, or marked as applied in this browser |
| Dismissed | status `dismissed` |
| Closed or stale | status `closed`, or an ISO `deadline` earlier than today |

When there are no roles with `firstSeen` equal to `lastUpdated`, the banner shows
"No roles clear the bar today." So on a run that finds nothing, the job should still
update `lastUpdated` (and `lastChecked` on rechecked roles) and commit.

### Rules for the job

* Output must be valid JSON (UTF 8). If the file fails to parse the page shows an error instead of roles.
* The page escapes everything: data is inserted as text, never as HTML, so markup in a field is shown literally and cannot run.
* The page never shows hyphens or dashes. Dashes inside data are rewritten for display (ranges become "to", other dashes become commas or spaces). ISO dates are shown as "Dec 2, 2026".

## Seed data

`data/roles.json` starts with 42 roles at `applied` status (employer only) and two sample
roles (`sample_1`, `sample_2`, flagged `"sample": true`) dated 2026-12-02 so the "New today"
banner has something to show. Delete the two sample roles when the first real run lands.

## Browser only state

"Mark as applied" and the theme and tab choices are stored in `localStorage` in the current
browser only. They do not change `roles.json` and do not sync between devices. Every
storage read and write is wrapped in try/catch, so private browsing or blocked storage only
means the marks reset on reload.
