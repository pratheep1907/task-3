/* Client layer: calls the mock endpoints and reports explicit UI states via onState(). */
(function (root) {
  // States: loading -> success | empty | error
  function loadServices(api, onState) {
    onState({ state: 'loading' });
    return api.request('GET', '/services').then(function (r) {
      if (!r.ok) return onState({ state: 'error', status: r.status, message: r.body.error.message });
      if (r.body.data.length === 0) return onState({ state: 'empty', rejected: r.body.meta.rejected });
      return onState({ state: 'success', services: r.body.data, rejected: r.body.meta.rejected });
    }, function (e) { onState({ state: 'error', status: 0, message: String(e) }); });
  }

  // States: submitting -> confirmed | error
  function submitBooking(api, payload, onState) {
    onState({ state: 'submitting' });
    return api.request('POST', '/bookings', payload).then(function (r) {
      if (!r.ok) return onState({ state: 'error', status: r.status, code: r.body.error.code, message: r.body.error.message });
      return onState({ state: 'confirmed', booking: r.body.data });
    }, function (e) { onState({ state: 'error', status: 0, message: String(e) }); });
  }

  var c = { loadServices: loadServices, submitBooking: submitBooking };
  if (typeof module !== 'undefined' && module.exports) module.exports = c; else root.BookingClient = c;
})(typeof window !== 'undefined' ? window : globalThis);
