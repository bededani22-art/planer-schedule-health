# Schedule Health Check · Plaነer

DCMA 14-point schedule-quality check for Primavera P6 `.xer` files, part of the Plaነer planning engineer toolkit.
Everything runs in the browser, and no file ever leaves the device.

© 2026 · All rights reserved by B-ዕድ

## What it checks

| Area | Contents |
|---|---|
| **DCMA 14-point** | Logic, leads, lags, relationship types, hard constraints, high float, negative float, high duration, invalid dates, resources, missed tasks, critical path continuity, CPLI, BEI |
| **Forensic checks** | Open ends (dangling), out-of-sequence progress, all constraints, calendars in use |
| **Critical path** | Uses P6's longest-path flag if the file has it, otherwise the lowest-float chain back from the finish |
| **Changes vs previous** (optional 2nd file) | Finish and milestone movement, activities added or deleted, duration / logic / constraint / calendar changes, **actual dates changed after they were recorded**, progress this period, float erosion, critical path changes |
| **Baseline** (optional 3rd file) | A true baseline for the missed-task and BEI checks |
| **Export** | Excel workbook (Summary, Findings, Critical path, Changes, Activities), and Print / PDF with every section expanded |

Other features: a project picker for XERs that hold several projects (such as TIA fragnets), a text-encoding picker for
Chinese or Arabic P6 installs, and a built-in fictional sample project to demo with.

## Run it

```powershell
npm install
npm run dev      # http://localhost:5173
npm test         # engine + export tests
npm run build    # static site in dist/
```

## Deploy

`dist/` is a plain static site, built with `base: "./"`, so it works from any folder:
- **GitHub Pages**: push the repo, build, and publish `dist/` (for example with the `peaceiris/actions-gh-pages` action), or commit `dist/` to a `gh-pages` branch.
- **Lovable**: connect the GitHub repo in Lovable and keep editing there.
- **Netlify / Vercel**: build command `npm run build`, output folder `dist`.

## Code map

```
src/engine/        pure TypeScript, no React — reuse it in ASCEND or other Plaነer tools
  xer.ts           XER reader (tab-separated %T/%F/%R tables, encoding detection)
  schedule.ts      activities, relationships, calendars, WBS paths
  dcma.ts          DCMA 14 + forensic checks + critical path trace
  compare.ts       update-to-update change log
  engine.test.ts   tests against the sample project (planted issues)
src/export/excel.ts  workbook builder (SheetJS, loaded only on export)
src/components/      Plaነer header/footer/medallion, drop zones, health ring, tables
public/samples/      fictional baseline + 2 updates (from xer-analyzer/samples/make_samples.py)
```

## Known limits

- DCMA check 12 traces the existing critical path. The official test (add delay, reschedule and check that the
  finish moves) needs a scheduling engine.
- CPLI working days are approximated from calendar days × working days per week. The tool does not read calendar exceptions.
- Without a baseline file, missed tasks and BEI use the planned dates stored in the current file.
- Activities are matched between files by Activity ID.

Never commit client XERs: `public/_local*` is git-ignored for local testing only.
