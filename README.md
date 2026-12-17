# Hidrats

A free, offline-capable web app (PWA) that helps a family weigh food to a **carbohydrate target per meal**.
You type in the target, pick the foods, and the app tells you how many grams of each to weigh. One food can
"fill the rest" of the target.

The interface is in **Latvian**. The code and this document are in English.

> **Not medical advice.** Hidrats only does arithmetic on food, grams and carbohydrate. It never calculates,
> suggests or shows insulin doses, corrections or glucose advice. Carbohydrate targets are typed in by the family
> (following their diabetes team's plan); the app never proposes or changes them.

## Rules the app follows

- **No insulin, no glucose advice.** Ever.
- **Targets are typed in.** There are no defaults.
- **A missing carbohydrate value is never 0.** A product cannot be used in a meal until an adult has checked its
  value against the package and confirmed it. Changing a value, or changing an ingredient of a homemade dish,
  sends it back to "needs checking".
- **No paid services, no accounts, no backend.** Everything runs in the browser.
- **All family data stays on the device.** No analytics, no ads, nothing personal in the code or the repository.
  The only network calls are product lookups to Open Food Facts (a barcode number) and loading the app itself.

## Features

- **Meal builder.** Choose a meal (breakfast, lunch, dinner, snack), add foods, enter amounts, optionally mark one
  food to fill the rest of the target. Shows what to weigh and the resulting carbohydrate, with amounts rounded to
  whole grams.
- **Pantry.** Products with carbohydrate per 100 g or 100 ml, favourites, and an "at home" mark.
- **Barcode scanning** with the phone camera, or by typing the number. Looks the product up on
  [Open Food Facts](https://world.openfoodfacts.org); the adult checks the value before it can be used.
- **Reading a nutrition table from a photo.** Runs entirely on the phone (Tesseract.js, bundled for offline use).
  It only pre-fills the fields. When it is unsure it leaves them empty or offers choices, and the photo is never
  stored. The adult always checks the result.
- **Homemade dishes.** Ingredients with amounts plus the weight of the cooked dish give carbohydrate per 100 g.
- **Saved meals.** Saved foods are recalculated against the current target each time. Meals whose foods are all
  "at home" are listed first.
- **Sharing between family phones.** Export checked products and meals as a file, import them on another phone
  (they arrive already checked, without the other phone's "at home" and favourite marks).
- **Backup and restore** of everything, including targets.
- **Works offline** once opened, and can be installed on the home screen.

## Use it

The app is a static website. Once published (see below) it lives at
`https://<your-github-username>.github.io/<repository-name>/`.

### Install on iPhone / iPad

1. Open the address in **Safari** (it must be Safari, not another browser).
2. Tap the Share button (square with an arrow).
3. Choose **Add to Home Screen**, then **Add**.
4. Open the app from the home screen once while online, so everything is saved on the phone.

Installing matters on iPhone: a website that is only opened in a Safari tab can have its stored data cleared
after a period of not being used.

### Install on Android

1. Open the address in **Chrome**.
2. Tap the three dots, then **Install app** (or **Add to Home screen**).

### Updates

New versions are downloaded in the background. They take effect the next time the app is fully closed and opened
again, so a meal that is being put together is never interrupted.

## Backup, restore and sharing

All of this is in **Iestatījumi** (Settings).

- **Saglabāt rezerves kopiju** saves one file with everything: products, dishes, saved meals and targets. Keep it
  somewhere safe, such as your e-mail or iCloud Drive. Do this regularly, and before changing phones.
- **Atjaunot no rezerves kopijas** replaces everything on the phone with the contents of a backup file, after a
  confirmation. Check the targets afterwards.
- **Kopīgot produktus un maltītes** creates a share file with the products and meals you choose. Only checked
  products are shared, and meals bring the products they need. Targets are never shared.
- **Importēt no faila** reads a share file, shows what would be added or updated, and only then imports.

On iPhone the share sheet is used (AirDrop, Messages, Mail, Files). The receiving phone saves the file to Files
first and then picks it with "Importēt no faila". Where no share sheet exists (most computers) the file is
downloaded instead.

## Publish your own copy (GitHub Pages)

You need a GitHub account. Nothing else, and nothing costs money.

1. Create a repository and push this code to the `main` branch.
2. In the repository go to **Settings → Pages** and set **Source** to **GitHub Actions**.
3. Push to `main`. The workflow in `.github/workflows/deploy.yml` runs the tests, builds the app and publishes it.
   If a test fails, nothing is published.
4. The address appears in the workflow run and under Settings → Pages.

The build uses relative paths (`base: './'`), so it works under any repository name.

## Develop

Requires Node.js 24 or newer.

```
npm install
npm run dev       # development server (the OCR files are copied into public/ automatically)
npm test          # all tests
npm run lint      # oxlint
npm run build     # production build into dist/, including the offline service worker
npm run preview   # serve the production build locally
```

The camera and the service worker need a secure origin: `localhost` works, and so does the published HTTPS site.
Opening the dev server from a phone on the local network does not, so test on the phone through the published
site.

### Checking the label reader against your own photos

The label reader has a test that runs against real photos. It is skipped unless you point it at a folder:

```
LABEL_PHOTOS="/path/to/photos" npx vitest run src/ocr/photos.test.ts --reporter=verbose
```

The folder holds the photos, a `crops.json` (the part of each photo that would be selected) and an
`expected.json` (what is really printed). Photos are never committed to this repository.

### Project layout

| Path | What is in it |
| --- | --- |
| `src/core/` | Pure logic with tests: meal arithmetic, parsing, barcodes, dishes, saved meals, share/backup files |
| `src/db/` | Local storage (IndexedDB through Dexie): products, saved meals, targets |
| `src/screens/`, `src/ui/` | The screens and small shared controls |
| `src/i18n/lv.ts` | **All** user-facing text, in Latvian, in one file |
| `src/ocr/` | Nutrition-table reading: image preparation, finding the carbohydrate row, reading the number |
| `src/services/` | Open Food Facts lookup, file sharing, storage persistence |
| `scripts/` | Copies the OCR files into `public/`, draws the icons, writes the offline service worker |

The engine and language data for the label reader are copied from `node_modules` into `public/tesseract/` by
`scripts/copy-ocr-assets.mjs` before each dev run and build. They are not committed.

## Data and privacy

- Products, dishes, saved meals and targets are stored in the browser's IndexedDB on each phone.
- Product lookups send only a barcode number to Open Food Facts. Photos of labels are processed on the phone
  and are never stored or sent anywhere.
- There are no accounts, tracking, analytics or advertising.

## Credits and licences

- Product data comes from [Open Food Facts](https://world.openfoodfacts.org) under the Open Database Licence
  (ODbL); product pictures are under CC BY-SA. Their values are always shown for an adult to check against the
  package.
- Barcode scanning: [ZXing](https://github.com/zxing-js/library). Text reading:
  [Tesseract.js](https://github.com/naptha/tesseract.js) with Tesseract language data.

## Limitations

- Reading a nutrition table from a photo is a convenience, not a guarantee. Curved or glossy packaging, poor light
  and unusual table layouts can make it leave fields empty. The adult checks every value either way.
- Open Food Facts values can be wrong or incomplete, which is why every product needs an adult's confirmation.
- Amounts are shown rounded to whole grams (or millilitres), and the shown carbohydrate is recalculated from the
  rounded amounts, so it can differ slightly from the target.
