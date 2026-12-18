# Koha DashboardPlus

A Koha plugin that adds a live statistics dashboard to the bottom of the main menu on the
staff interface main page. It does not read or change News items or any other page content.

Built for Koha 26.11; requires 24.05 or later.

## Widgets

- **Today's Circulation (Live):** checkouts, renewals and checkins per library for today,
  refreshed automatically while the page is open.

Under it, a **More Details** button opens a pop-up with more, so the main page stays short. Hover over
the button (or click or tap it) to open the pop-up; close it with the X, Esc, a click outside, or
by moving the mouse off it. Each part can be turned off on the Configure page:

- **Holds:** waiting for pickup, expiring in 3 days, and to pull from the shelf (holds queue)
- **Transfers in transit** to each library, and those over 7 days
- **Overdues:** items overdue and patrons with overdues
- **This week vs. last week:** circulation for the last 7 days against the 7 before, with a
  14-day sparkline
- **Busiest hours today**, all libraries together
- **Top 10 checked-out titles this month**
- **Collection this month:** items added and items marked lost
- **Patrons:** new this month, and active borrowers this school year as a share of all patrons
  (the school year start date is set on the Configure page, August 1 by default)
- **Pending queues:** purchase suggestions, patron edit requests, items without a barcode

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
- Data comes from two read-only REST routes: `GET /api/v1/contrib/dashboardplus/circulation/today`
  (today's rows in the `statistics` table) and `GET /api/v1/contrib/dashboardplus/extras` (the
  pop-up, loaded only when it is opened). Staff need the `catalogue` permission. The queries are in
  `Stats.pm`.

## Tests

```sh
cd plugin && prove -I. -It/lib t/
```
