/* Mock service + booking API. Runs in browser and Node. No network, no real systems. */
(function (root) {
  var SLOTS = ['09:00', '11:00', '15:30'];
  var ID_RE = /^SERVICE-\d{4}$/;

  // Documented constraints (see README). Returns a list of problems; never "fixes" a record.
  function validateService(s) {
    var p = [];
    if (!s || typeof s !== 'object') return ['record is not an object'];
    if (typeof s.service_id !== 'string' || !ID_RE.test(s.service_id)) p.push('service_id missing or not SERVICE-####');
    if (typeof s.name !== 'string' || !s.name.trim()) p.push('name missing');
    if (!Number.isInteger(s.duration_min) || s.duration_min < 1 || s.duration_min > 240) p.push('duration_min missing or not an integer 1-240');
    if (typeof s.price !== 'number' || !isFinite(s.price) || s.price <= 0) p.push('price missing or not a number > 0');
    if (SLOTS.indexOf(s.available_slot) === -1) p.push('available_slot missing or not one of ' + SLOTS.join('/'));
    return p;
  }

  function create(opts) {
    opts = opts || {};
    var data = opts.data || [];
    var latency = opts.latency || [500, 1000]; // ms [min, max]
    var scenario = opts.scenario || 'normal';  // normal | empty | server_error
    var bookings = [];
    var seq = 0;

    function wait() {
      var ms = latency[0] + Math.random() * (latency[1] - latency[0]);
      return new Promise(function (res) { setTimeout(res, ms); });
    }
    function reply(status, body) { return { status: status, ok: status >= 200 && status < 300, body: body }; }
    function err(status, code, message) { return reply(status, { error: { code: code, message: message } }); }

    function listServices() {
      if (scenario === 'server_error') return err(503, 'service_unavailable', 'Mock server is unavailable');
      var source = scenario === 'empty' ? [] : data;
      var valid = [], rejected = [];
      source.forEach(function (s, i) {
        var problems = validateService(s);
        if (problems.length) rejected.push({ index: i, service_id: s && s.service_id, problems: problems });
        else valid.push(s);
      });
      return reply(200, { data: valid, meta: { count: valid.length, rejected: rejected } });
    }

    function getService(id) {
      if (scenario === 'server_error') return err(503, 'service_unavailable', 'Mock server is unavailable');
      var s = data.filter(function (x) { return x.service_id === id; })[0];
      return s ? reply(200, { data: s }) : err(404, 'not_found', 'No service ' + id);
    }

    function createBooking(b) {
      if (scenario === 'server_error') return err(503, 'service_unavailable', 'Mock server is unavailable');
      b = b || {};
      if (!b.service_id) return err(400, 'missing_field', 'service_id is required');
      if (!b.slot) return err(400, 'missing_field', 'slot is required');
      if (typeof b.customer_name !== 'string' || !b.customer_name.trim()) return err(400, 'missing_field', 'customer_name is required');
      var s = data.filter(function (x) { return x.service_id === b.service_id; })[0];
      if (!s) return err(404, 'not_found', 'No service ' + b.service_id);
      if (b.slot !== s.available_slot) return err(422, 'slot_not_offered', b.service_id + ' is only offered at ' + s.available_slot + ', not ' + b.slot);
      var taken = bookings.some(function (x) { return x.service_id === b.service_id && x.slot === b.slot; });
      if (taken) return err(409, 'slot_taken', b.service_id + ' at ' + b.slot + ' is already booked');
      var rec = { booking_id: 'BOOKING-' + String(++seq).padStart(4, '0'), service_id: b.service_id, slot: b.slot, customer_name: b.customer_name.trim(), status: 'confirmed' };
      bookings.push(rec);
      return reply(201, { data: rec });
    }

    return {
      SLOTS: SLOTS,
      setScenario: function (s) { scenario = s; },
      getBookings: function () { return bookings.slice(); },
      // fetch-like entry point: request('GET','/services')
      request: function (method, path, body) {
        return wait().then(function () {
          var m;
          if (method === 'GET' && path === '/services') return listServices();
          if (method === 'GET' && (m = path.match(/^\/services\/([^/]+)$/))) return getService(m[1]);
          if (method === 'POST' && path === '/bookings') return createBooking(body);
          return err(404, 'no_route', method + ' ' + path + ' does not exist');
        });
      }
    };
  }

  var api = { create: create, validateService: validateService, SLOTS: SLOTS };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.MockApi = api;
})(typeof window !== 'undefined' ? window : globalThis);
