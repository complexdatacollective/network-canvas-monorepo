// Inlined by NetworkCanvasModule::inject() into the REDCap page, inside an
// IIFE that defines `jsmo` (the External Module JavaScript object) and `cfg`.
// It publishes the host adapter the interview bundle (in an iframe) reads as
// `window.parent.NC_REDCAP_HOST`. Every request carries REDCap's signed
// context: the record is never sent by the browser.

function unwrap(res) {
  if (res && res.error) {
    var e = new Error(
      res.error +
        (res.problems ? ': ' + res.problems.join('; ') : '') +
        (res.detail ? ' ' + JSON.stringify(res.detail) : ''),
    );
    e.response = res;
    throw e;
  }
  return res;
}

function call(action, payload) {
  return jsmo.ajax(action, payload).then(unwrap);
}

// Save points do not use jsmo.ajax(): its fetch cannot be given
// `keepalive`, so a save started while the tab closes dies with the page.
// This builds the same request (endpoint, signed context, CSRF token) as the
// framework's jsmo.ajax() and sends it with fetch, with `keepalive` when the
// page is going away. Browsers limit keepalive bodies to 64 KB in total; a
// larger save is sent without it, and the browser's write-ahead copy covers it.
var KEEPALIVE_LIMIT = 60000;
var encoder = new TextEncoder();
function post(action, payload, keepalive) {
  var t = cfg.transport;
  var body = JSON.stringify(payload);
  var size = encoder.encode(body).length + t.verification.length + 1000;
  var useKeepalive = keepalive && size <= KEEPALIVE_LIMIT;
  if (keepalive && !useKeepalive) timings.keepaliveTooLarge = size;
  var form = new FormData();
  form.append('verification', t.verification);
  form.append('action', action);
  form.append('payload', body);
  form.append('redcap_external_module_csrf_token', t.csrfToken);
  form.append('redcap_csrf_token', t.csrfToken);
  return fetch(t.endpoint, {
    method: 'POST',
    body: form,
    keepalive: useKeepalive,
    credentials: 'same-origin',
  })
    .then(function (r) {
      return r.json();
    })
    .then(function (r) {
      if (!r || r.success !== true)
        throw new Error((r && r.error) || 'Request failed');
      return unwrap(r.payload);
    });
}

// The values of the module's fields on the survey form. The server's copy
// changes as the interview saves; the form still shows the values from when
// the page was drawn, and REDCap saves every field on the page when the page
// is submitted. So the newest values are copied into the form first.
var hostValues = {};
function setFormValues(values) {
  Object.keys(values || {}).forEach(function (name) {
    var v = values[name];
    document
      .querySelectorAll('#form [name="' + name + '"]')
      .forEach(function (el) {
        el.value = v;
      });
    document
      .querySelectorAll('#form input[type=radio][name="' + name + '___radio"]')
      .forEach(function (el) {
        el.checked = el.value === v;
      });
  });
}

var timings = {};
window.NC_TIMINGS = timings;

window.NC_REDCAP_HOST = {
  mode: cfg.mode,
  returnCode: !!cfg.returnCode,
  emailKnown: !!cfg.emailKnown,
  record: cfg.record,
  recordIdField: cfg.recordIdField,
  hostInstrument: cfg.hostInstrument,
  mark: function (name) {
    timings[name] = Math.round(performance.now());
  },
  loadProtocol: function () {
    return call('get-protocol', null).then(function (res) {
      // protocol.json and a signed address for each resource: the resources
      // are fetched by the interview when a stage shows them.
      if (typeof res.protocol === 'string') {
        timings.protocolBytes = res.protocol.length;
        timings.protocolServerMs = res.ms;
        return { payload: res, name: res.name, id: res.id };
      }
      var bin = atob(res.base64);
      var bytes = new Uint8Array(bin.length);
      for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
      timings.protocolBytes = bytes.length;
      return { bytes: bytes, name: res.name, id: res.id };
    });
  },
  loadProgress: function () {
    return call('load', null).then(function (res) {
      hostValues = res.hostValues || {};
      timings.loadedRevision = res.revision;
      return {
        status: res.status,
        progress: res.progress,
        revision: res.revision,
        writer: res.writer,
        seq: res.seq,
        journalKey: res.journalKey,
        sessionId: res.sessionId || '',
        // Longitudinal: this wave, and the latest earlier wave with a
        // finished interview.
        wave: res.wave || null,
        // A finished interview: when it finished, and its finish stage.
        finished: res.finished || null,
      };
    });
  },
  // Longitudinal: the record's fields on the previous wave's nc_ instruments.
  loadPreviousWave: function () {
    return call('previous-wave', null);
  },
  // A save point: the whole interview, written into the record as the
  // finish writes it, with nc_status 1 (in progress).
  saveProgress: function (req) {
    var t = performance.now();
    var payload = {
      snapshot: JSON.stringify(req.progress.snapshot),
      rows: JSON.stringify(req.rows),
      step: req.progress.step,
      protocolHash: req.progress.protocolHash,
      protocolLabel: req.protocolLabel,
      warnings: req.warnings,
      revision: req.revision,
      writer: req.writer,
      seq: req.seq,
      unloading: req.unloading,
    };
    var bytes = payload.snapshot.length + payload.rows.length;
    timings.lastProgressBytes = bytes;
    timings.maxProgressBytes = Math.max(timings.maxProgressBytes || 0, bytes);
    if (req.unloading)
      timings.unloadingSaves = (timings.unloadingSaves || 0) + 1;
    timings.savesInFlight = (timings.savesInFlight || 0) + 1;
    function settled() {
      timings.savesInFlight -= 1;
    }
    return post('save-progress', payload, req.unloading).then(
      function (res) {
        settled();
        if (res.conflict) {
          timings.conflicts = (timings.conflicts || 0) + 1;
          return { conflict: true, revision: res.revision };
        }
        if (res.hostValues) hostValues = res.hostValues;
        timings.lastProgressSaveMs = Math.round(performance.now() - t);
        timings.lastProgressServerMs = res.ms;
        timings.progressSaves = (timings.progressSaves || 0) + 1;
        timings.revision = res.revision;
        if (res.ignored) timings.ignoredSaves = (timings.ignoredSaves || 0) + 1;
        return { revision: res.revision, ignored: !!res.ignored };
      },
      function (error) {
        settled();
        timings.saveErrors = (timings.saveErrors || 0) + 1;
        timings.lastSaveError = String((error && error.message) || error);
        throw error;
      },
    );
  },
  finish: function (req) {
    var t = performance.now();
    return call('finish', {
      snapshot: JSON.stringify(req.snapshot),
      rows: JSON.stringify(req.rows),
      finish: req.finish,
      protocolLabel: req.protocolLabel,
      warnings: req.warnings,
      step: req.step,
      protocolHash: req.protocolHash,
      revision: req.revision,
      writer: req.writer,
      seq: req.seq,
    }).then(function (res) {
      if (res.conflict) return { conflict: true, revision: res.revision };
      timings.finishRoundTripMs = Math.round(performance.now() - t);
      timings.finishServer = res.timings;
      timings.finishRows = res.rows;
      timings.finishDeleted = res.deleted;
      window.NC_FINISH_RESULT = res;
      hostValues = res.hostValues || hostValues;
      if (cfg.mode === 'survey') setFormValues(hostValues);
      return { ok: true };
    });
  },
};

if (cfg.mode === 'survey') {
  // Hand control back to REDCap: submitting the page marks the survey
  // complete and continues to whatever REDCap shows next (survey queue,
  // auto-continue, completion text).
  window.NC_REDCAP_HOST.afterFinish = function () {
    dataEntrySubmit('submit-btn-saverecord');
  };
  if (cfg.saveAndReturn) {
    // REDCap's own Save & Return Later: the response is saved as partial and
    // REDCap shows the return code, with the option to email the link.
    window.NC_REDCAP_HOST.saveAndReturn = function () {
      setFormValues(hostValues);
      dataEntrySubmit('submit-btn-savereturnlater');
    };
  }
} else {
  window.NC_REDCAP_HOST.close = function () {
    location.reload();
  };
}

function open() {
  if (document.getElementById('nc-frame')) return;
  timings.open = Math.round(performance.now());
  var f = document.createElement('iframe');
  f.id = 'nc-frame';
  f.title = 'Network Canvas interview';
  f.src = cfg.appUrl;
  document.body.appendChild(f);
  document.body.classList.add('nc-open');
  f.focus();
}

function whenReady(fn) {
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', fn);
  else fn();
}

whenReady(function () {
  if (cfg.mode === 'survey') {
    document.body.classList.add('nc-survey');
    open();
    return;
  }
  // Co-produced: the researcher starts the interview from the form.
  var label =
    cfg.status === '2'
      ? 'Open the finished interview'
      : cfg.status === '1'
        ? 'Resume the Network Canvas interview'
        : 'Start the Network Canvas interview';
  var box = document.createElement('div');
  box.id = 'nc-launch';
  box.innerHTML =
    '<b>Network Canvas</b> &mdash; record ' +
    String(cfg.record).replace(/[<>&]/g, '') +
    '. <button type="button" class="btn btn-primaryrc btn-sm" id="nc-launch-btn"></button>';
  box.querySelector('button').textContent = label;
  box.querySelector('button').addEventListener('click', open);
  var form =
    document.getElementById('questiontable') || document.getElementById('form');
  form.parentNode.insertBefore(box, form);
});
