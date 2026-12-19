# Task 03 – Integrate mock API (service booking site)

**All data is synthetic** (fictional "Sample A/B/C" services). No network calls, accounts, credentials or personal data are used.

## What was built
A small booking page that talks to a **mock API** with explicit **loading states**.

| Endpoint | Purpose | Responses |
|---|---|---|
| `GET /services` | List services | 200 (data + `meta.rejected`), 503 |
| `GET /services/:id` | One service | 200, 404, 503 |
| `POST /bookings` | Create booking `{service_id, slot, customer_name}` | 201, 400, 404, 409, 422, 503 |

The mock (`src/mock-api.js`) adds 600–1200 ms latency in the browser so loading states are visible. `src/client.js` turns each call into UI states: `loading → success | empty | error` and `submitting → confirmed | error`. `index.html` renders them (skeleton rows, disabled buttons, retry, messages).

## Files
```
index.html            page (open directly in a browser)
src/mock-api.js       mock endpoints + validation
src/client.js         calls endpoints, emits loading/empty/error states
src/services-data.js  generated copy of data/mock-input.json for the browser
data/                 ORIGINAL inputs, unchanged: mock-input.json, practice-data.csv, data-dictionary.csv
tests/run-tests.js    Node tests (T01–T09)  ->  validation-log.csv, test-log.txt
tests/ui-check.py     headless-browser check (T10–T12) -> screenshots/, ui-check-log.txt
validation-log.csv    expected / observed / pass_fail / evidence (template columns)
```

## Run it
- **Page:** double-click `index.html` (any modern browser). Use the scenario dropdown (Normal / Empty / Server error), click a row, then book.
- **Tests:** `node tests/run-tests.js` (Node 18+, no dependencies).
- **UI check (optional):** `pip install playwright && playwright install chromium && python3 tests/ui-check.py`.

## Original-to-output workflow
`data/mock-input.json` (original, 24 records × 5 fields) → copied unchanged into `src/services-data.js` → served by `GET /services` → validated → displayed. Test T08 confirms `practice-data.csv` and the JSON are identical records.
No preceding-task output was supplied, so the baseline was reconstructed directly from the supplied input.

## Fields and documented constraints
| Field | Unit / format | Constraint enforced |
|---|---|---|
| service_id | text | `SERVICE-` + 4 digits (kept as text) |
| name | text | not empty |
| duration_min | minutes | whole number 1–240 |
| price | number; **currency not specified** in the data dictionary, so none is shown | > 0 |
| available_slot | HH:MM | one of 09:00, 11:00, 15:30 |

Booking rules: all three fields required; service must exist; slot must equal the service's `available_slot`; the same service+slot can't be booked twice.
**Missing or invalid values are never replaced.** A bad record is left out of the list and reported in `meta.rejected` with the reason (T06); the page shows a count.

## Changes made to the input
None. The original files are untouched; the only derived file is `src/services-data.js` (same content wrapped in a script for `file://` use).

## Validation summary (12 cases, all PASS – see `validation-log.csv`)
Required three: **T01** normal, **T02** empty input, **T03** constraint violation (slot not offered → 422). Extra: duplicate booking, 503 outage, record missing a field, missing/unknown booking input, CSV/JSON parity, loading-delay timing, and three browser checks with screenshots.

## Assumptions and limitations
- The "server" is an in-browser JavaScript mock; bookings are kept in memory and disappear on reload.
- Slot assumption: each service has a single available slot, taken from the data.
- `customer_name` is free text; use fictional names only.
- Latency and the three scenarios are simulated, not real network conditions; there is no authentication, payment or time-zone handling.
- Browser checks were run once in headless Chromium; other browsers weren't tested.
