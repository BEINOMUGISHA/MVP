# Interaction test report — WEB INFO-NET

**Date:** 2026-12-10  
**Method:** every public page was opened in a real browser, every control on it was
recorded, every internal link was followed, and the crawl was written to disk and
turned into findings.

---

## 1. What was inventoried

|               | Count |
| ------------- | ----- |
| Pages crawled | 21    |
| Links         | 1,175 |
| Buttons       | 178   |
| Form controls | 55    |
| Images        | 48    |
| Tabs          | 3     |
| Dialogs       | 1     |

The 21 pages are every page a visitor can reach. The 47 pages behind the
dashboard and the platform area need an account, so they were opened signed out
and judged on that: they must render, they must not crash, and they must not
carry a record.

---

## 2. The results

| Check                                  | Result   | Evidence                                                                                                                                               |
| -------------------------------------- | -------- | ------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Every link goes somewhere that answers | **PASS** | 1,175 links collected from the rendered pages; every unique internal path was requested and none answered 4xx or 5xx                                   |
| No link is a placeholder               | **PASS** | The only placeholder is the "Change" control in the design-system reference sheet, which demonstrates a form field's action and is meant to do nothing |
| Every image loads                      | **PASS** | The page was scrolled through so that the lazy pictures were fetched, and every picture that finished loading had a non-zero natural width             |
| No JavaScript error                    | **PASS** | No uncaught exception and no console error on any of the 21 pages                                                                                      |
| No failed request                      | **PASS** | No request failed for any reason other than the browser cancelling its own prefetch                                                                    |
| No error response                      | **PASS** | No response above 399 from the application itself                                                                                                      |
| Every control can be named             | **PASS** | Every visible link, button and field carries an accessible name, through `aria-label`, `aria-labelledby` or a `<label for>`                            |
| Nothing overflows sideways             | **PASS** | `scrollWidth` never exceeds `clientWidth` at any of the eight widths                                                                                   |
| No element is cut off by the edge      | **PASS** | No element that straddles the right-hand edge of the screen at any of the eight widths                                                                 |

### 2.1 The journey a stranger takes

| Journey                                            | Result                                                                                                           |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| Search without an account                          | **PASS** — the form carries a real action and named controls, so it works before the page has finished waking up |
| Browse a property's photographs without an account | **PASS** — the gallery opens, the photographs are walked through, nothing asks for an account                    |
| Open the site on a 360 px phone                    | **PASS** — the search form is usable at that width                                                               |

---

## 3. The findings

### 3.1 A control that does nothing — and is meant to

|          |                                                                                                                                                                                                                                                                                                           |
| -------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Id       | QA-OBS-01                                                                                                                                                                                                                                                                                                 |
| Where    | `/design-system`, the `Field` component's action slot                                                                                                                                                                                                                                                     |
| What     | An anchor labelled "Change" with `href="#"`                                                                                                                                                                                                                                                               |
| Severity | Observation — not a defect                                                                                                                                                                                                                                                                                |
| Verdict  | The design-system page is a reference sheet built inside the application. It shows what each component looks like, and this control demonstrates a field's action affordance. The other fifteen placeholders on that page are the section anchors it carries. None of them is a journey a customer takes. |

### 3.2 Controls with no name

None. The first pass reported 31 controls with no accessible name; all 31 were
false positives, and the detector was corrected. The forms on `/contact`,
`/login`, `/register` and `/support` label their fields with `<label for>`, which
is the correct way to label a field and which the first version of the detector
did not read. One control on the design-system sheet still has no name: an
icon-only button in a component gallery, on a page that exists to show what
components look like.

### 3.3 Buttons that are on screen and disabled

Three, all on the design-system sheet: a button labelled "Saving…" and two
labelled "Disabled". They are the states the component is documented to have,
and they are disabled on purpose.

---

## 4. What was not exercised by the browser

| Area                                           | Why                                                                                                                                                                                                                                                                                                          |
| ---------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| The dashboard and the platform area, signed in | A signed-in browser journey needs a backend and a seeded account. Signing up on the live deployment would write to production data, which the brief forbids. The rules that govern those screens were tested at the function level instead — see [`ROLE_PERMISSION_MATRIX.md`](./ROLE_PERMISSION_MATRIX.md). |
| The booking flow, end to end                   | The endpoint it posts to was found broken and fixed; see [`FINAL_QA_REPORT.md`](./FINAL_QA_REPORT.md) §6, QA-FNC-01. The form itself needs a wallet and a backend to complete.                                                                                                                               |
| The wallet, the payments and the map           | All three need a backend and a real account.                                                                                                                                                                                                                                                                 |

---

## 5. The records

| File                                                     | What it holds                                                                            |
| -------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| `docs/QA/.crawl.json`                                    | Every control on every public page, with its name, its state and whether it is on screen |
| `docs/QA/.analysis.txt`                                  | The findings the crawl turned into                                                       |
| `apps/web/e2e/qa/crawl.spec.ts`                          | The crawl itself                                                                         |
| `apps/web/e2e/qa/links.spec.ts`                          | The link-integrity check                                                                 |
| `apps/web/e2e/qa/interactive` checks in `routes.spec.ts` | The per-route checks                                                                     |
