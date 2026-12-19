/* Run with: node tests/run-tests.js   (no dependencies). Writes validation-log.csv and test-log.txt */
const fs = require('fs'), path = require('path');
const MockApi = require('../src/mock-api.js');
const Client = require('../src/client.js');
const DATA = require('../src/services-data.js');

const root = path.join(__dirname, '..');
const fast = { latency: [5, 5] };
const rows = [], logLines = [];
const log = (s) => { logLines.push(s); console.log(s); };

// Collects the sequence of UI states emitted by the client.
const states = () => { const a = []; return { a, cb: (s) => a.push(s) }; };

async function test(id, name, expected, fn) {
  let observed, pass;
  try { const r = await fn(); observed = r.observed; pass = r.pass; }
  catch (e) { observed = 'Threw: ' + e.message; pass = false; }
  rows.push({ test_id: id, test_case: name, expected, observed, pass_fail: pass ? 'PASS' : 'FAIL', evidence: 'test-log.txt#' + id });
  log(`\n[${id}] ${name}\n  expected: ${expected}\n  observed: ${observed}\n  result:   ${pass ? 'PASS' : 'FAIL'}`);
}

function parseCsv(file) {
  const [h, ...ls] = fs.readFileSync(file, 'utf8').trim().split(/\r?\n/);
  const cols = h.split(',');
  return ls.map((l) => Object.fromEntries(l.split(',').map((v, i) => [cols[i], v])));
}

(async () => {
  log('Task 03 – mock API validation run (synthetic data only)');

  await test('T01', 'Normal input', 'GET /services returns 200 with 24 valid records, 0 rejected; UI states loading -> success',
    async () => {
      const api = MockApi.create({ data: DATA, ...fast }); const s = states();
      await Client.loadServices(api, s.cb);
      const seq = s.a.map((x) => x.state).join(' -> '); const last = s.a[s.a.length - 1];
      return { observed: `states ${seq}; ${last.services && last.services.length} records; ${last.rejected && last.rejected.length} rejected`,
        pass: seq === 'loading -> success' && last.services.length === 24 && last.rejected.length === 0 };
    });

  await test('T02', 'Missing or empty input', 'Empty server response gives 200 with 0 records; UI states loading -> empty; no error thrown',
    async () => {
      const api = MockApi.create({ data: DATA, scenario: 'empty', ...fast }); const s = states();
      await Client.loadServices(api, s.cb);
      const seq = s.a.map((x) => x.state).join(' -> ');
      return { observed: `states ${seq}`, pass: seq === 'loading -> empty' };
    });

  await test('T03', 'Constraint violation', 'Booking SERVICE-0001 (offered 11:00) at 15:30 is rejected with 422 slot_not_offered; UI states submitting -> error; no booking stored',
    async () => {
      const api = MockApi.create({ data: DATA, ...fast }); const s = states();
      await Client.submitBooking(api, { service_id: 'SERVICE-0001', slot: '15:30', customer_name: 'Test Customer' }, s.cb);
      const seq = s.a.map((x) => x.state).join(' -> '); const last = s.a[s.a.length - 1];
      return { observed: `states ${seq}; status ${last.status} ${last.code}; bookings stored: ${api.getBookings().length}`,
        pass: seq === 'submitting -> error' && last.status === 422 && last.code === 'slot_not_offered' && api.getBookings().length === 0 };
    });

  await test('T04', 'Valid booking, then duplicate', 'First booking returns 201 confirmed (BOOKING-0001); same service+slot again returns 409 slot_taken',
    async () => {
      const api = MockApi.create({ data: DATA, ...fast }); const a = states(), b = states();
      const p = { service_id: 'SERVICE-0003', slot: '09:00', customer_name: 'Test Customer' };
      await Client.submitBooking(api, p, a.cb); await Client.submitBooking(api, p, b.cb);
      const l1 = a.a[a.a.length - 1], l2 = b.a[b.a.length - 1];
      return { observed: `1st: ${l1.state} ${l1.booking && l1.booking.booking_id}; 2nd: ${l2.state} ${l2.status} ${l2.code}`,
        pass: l1.state === 'confirmed' && l1.booking.booking_id === 'BOOKING-0001' && l2.status === 409 && l2.code === 'slot_taken' };
    });

  await test('T05', 'Server error', 'Simulated outage returns 503; UI states loading -> error with message (retry possible)',
    async () => {
      const api = MockApi.create({ data: DATA, scenario: 'server_error', ...fast }); const s = states();
      await Client.loadServices(api, s.cb);
      const seq = s.a.map((x) => x.state).join(' -> '); const last = s.a[s.a.length - 1];
      return { observed: `states ${seq}; status ${last.status}; message "${last.message}"`, pass: seq === 'loading -> error' && last.status === 503 };
    });

  await test('T06', 'Missing field inside a record', 'Record with price removed is rejected and reported with a reason; it is NOT given a default value; other records still returned',
    async () => {
      const bad = DATA.map((x) => ({ ...x })); delete bad[4].price;
      const api = MockApi.create({ data: bad, ...fast }); const r = await api.request('GET', '/services');
      const rej = r.body.meta.rejected;
      return { observed: `${r.body.data.length} returned; rejected ${JSON.stringify(rej)}`,
        pass: r.body.data.length === 23 && rej.length === 1 && rej[0].service_id === 'SERVICE-0005' && !r.body.data.some((x) => x.service_id === 'SERVICE-0005') };
    });

  await test('T07', 'Booking with missing / unknown input', 'Missing service_id -> 400 missing_field; unknown service -> 404 not_found; blank customer_name -> 400; unknown route -> 404 no_route',
    async () => {
      const api = MockApi.create({ data: DATA, ...fast });
      const r1 = await api.request('POST', '/bookings', { slot: '11:00', customer_name: 'X' });
      const r2 = await api.request('POST', '/bookings', { service_id: 'SERVICE-9999', slot: '11:00', customer_name: 'X' });
      const r3 = await api.request('POST', '/bookings', { service_id: 'SERVICE-0001', slot: '11:00', customer_name: '  ' });
      const r4 = await api.request('GET', '/nothing');
      const o = [r1, r2, r3, r4].map((r) => r.status + ' ' + r.body.error.code);
      return { observed: o.join('; '), pass: o.join('|') === '400 missing_field|404 not_found|400 missing_field|404 no_route' };
    });

  await test('T08', 'Input parity: CSV vs JSON', 'practice-data.csv and mock-input.json contain identical records (24 x 5 fields) after converting CSV text to numbers',
    async () => {
      const csv = parseCsv(path.join(root, 'data/practice-data.csv')).map((r) => ({ ...r, duration_min: +r.duration_min, price: +r.price }));
      const json = JSON.parse(fs.readFileSync(path.join(root, 'data/mock-input.json'), 'utf8'));
      const same = JSON.stringify(csv) === JSON.stringify(json);
      return { observed: `csv ${csv.length} rows, json ${json.length} rows, identical: ${same}`, pass: same && csv.length === 24 };
    });

  await test('T09', 'Loading state is visible before data arrives', 'With 300 ms latency the first state ("loading") is emitted immediately and "success" only after >= 250 ms',
    async () => {
      const api = MockApi.create({ data: DATA, latency: [300, 300] }); const t0 = Date.now(); const stamp = [];
      await Client.loadServices(api, (s) => stamp.push([s.state, Date.now() - t0]));
      return { observed: stamp.map(([s, ms]) => `${s}@${ms}ms`).join(', '), pass: stamp[0][0] === 'loading' && stamp[0][1] < 50 && stamp[1][1] >= 250 };
    });

  const esc = (v) => /[",\n]/.test(v) ? '"' + String(v).replace(/"/g, '""') + '"' : v;
  const cols = ['test_id', 'test_case', 'expected', 'observed', 'pass_fail', 'evidence'];
  fs.writeFileSync(path.join(root, 'validation-log.csv'), [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\r\n') + '\r\n');
  fs.writeFileSync(path.join(root, 'test-log.txt'), logLines.join('\n') + '\n');
  const failed = rows.filter((r) => r.pass_fail !== 'PASS').length;
  log(`\n${rows.length - failed}/${rows.length} passed`);
  fs.writeFileSync(path.join(root, 'test-log.txt'), logLines.join('\n') + '\n');
  process.exit(failed ? 1 : 0);
})();
