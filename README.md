# Koha DashboardPlus

A Koha plugin that adds a live statistics dashboard to the bottom of the main menu on the
staff interface main page. It does not read or change News items or any other page content.

Built for Koha 26.11; requires 24.05 or later.

## Widgets

- **Today's Circulation (Live):** checkouts, renewals and checkins per library for today,
  refreshed automatically while the page is open.

## Languages

The dashboard and its Configure page follow each staff member's Koha language. English, Spanish,
French, Welsh, Scottish Gaelic and Irish ship today. See [docs/translating.md](docs/translating.md).

## Install

1. Run `plugin/build.sh` (it writes `dist/koha-plugin-dashboardplus-<version>.kpz`), or download
   the `.kpz` from the latest GitHub Actions run.
2. In Koha, go to Administration › Manage plugins › Upload plugin and upload the `.kpz`.
3. Make sure `enable_plugins` is on in `koha-conf.xml`, and restart Plack so the plugin's REST
   route is loaded.
4. Use the plugin's **Configure** action to change the heading or refresh interval.

## How it works

- `intranet_js` adds `js/dashboard.js` to staff pages; the script only runs on the main page
  (`body#main_intranet-main`) and appends its own section to the bottom of the main column.
- Data comes from `GET /api/v1/contrib/dashboardplus/circulation/today`, which counts today's
  rows in the `statistics` table. Staff need the `catalogue` permission.

## Tests

```sh
cd plugin && prove -I. -It/lib t/
```
