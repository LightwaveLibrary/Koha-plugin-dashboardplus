# Translating Koha DashboardPlus

Everything the dashboard says to staff (headings, column names, status and error messages, and
the plugin's Configure page) comes from
`plugin/Koha/Plugin/Com/LightwaveLibrary/DashboardPlus/i18n/<lang>.json`.

The language is the staff member's Koha language: the one they pick in the staff interface,
which Koha writes into the page as `<html lang="es-ES">`. Nothing needs setting up.

## Shipped languages

| Code | Language | State |
|---|---|---|
| `en` | English | Source text |
| `es` | Español | Draft, needs review by a native speaker |
| `fr` | Français | Draft, needs review by a native speaker |
| `cy` | Cymraeg (Welsh) | Draft, needs review by a native speaker |
| `gd` | Gàidhlig (Scottish Gaelic) | Draft, needs careful review by a native speaker |
| `ga` | Gaeilge (Irish) | Draft, needs careful review by a native speaker |

These are the same languages as Koha Yellow Sticky and Koha OfflinePlus.

## The file format

Each file is one flat JSON object: `"key": "text"`. `en.json` holds every key and is the source.

- `_language` is the language's own name.
- `{name}` is a placeholder. Keep every placeholder from the English text, in whatever order the
  sentence needs. The tests fail if one is lost or added.
- A key you leave out, or leave empty, shows in English. Partial translations are fine.

How a language is picked: `fr-CA` uses `fr-ca.json` if it exists, otherwise `fr.json`, otherwise
English. So `fr.json` covers every French-speaking region, and a regional file can override just
the keys that differ.

Dates, times and numbers on the dashboard are written by the browser in the same language.

## Adding a language

1. Copy `en.json` to `<code>.json`, using the base language code (`de`, `pt`) or a full tag if
   the variant matters (`pt-br`). Use lower case.
2. Translate the values. Leave the keys alone.
3. Run the tests: `cd plugin && prove -I. -It/lib t/`.

## What is not translated

- The plugin's name and one-line description in Koha's plugin list (Koha reads them from the
  plugin's metadata, which has one language).
- Library names, which come from Koha as they are.
- A custom section heading set on the Configure page. Leave it empty to get the translated
  "Daily Statistics".
