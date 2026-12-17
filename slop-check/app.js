// Free UI slop check (/slop-check/). Talks to the norma-check API:
//   POST {apiBase}/api/slop-check { url } -> { id }
//   GET  {apiBase}/api/slop-check/{id}    -> { status, step, result | error }
(function () {
  'use strict';
  var cfg = window.NORMA || {};
  var API = String(cfg.apiBase || '').replace(/\/+$/, '');
  if (API) { try { if (new URL(API).origin === location.origin) API = ''; } catch (e) { API = ''; } }
  API += '/api/slop-check';

  var $ = function (id) { return document.getElementById(id); };
  var form = $('form'), input = $('u'), go = $('go'), err = $('ue'), st = $('st'), cancel = $('cancel');
  var res = $('res'), copied = $('copied');
  var run = 0; // increments on every start/cancel, so stale polls stop

  var MSG = {
    empty: 'Paste a page link first.',
    invalid: 'That does not look like a web address. Paste the full link, for example my-toolkits.com/norma-ui.',
    private: 'We can only open public pages. For localhost or a staging site behind a login, run the checker from the pack in your own browser.',
    unreachable: 'We could not reach that site. Check the address, or try again in a minute if the site is down.',
    wall: 'The page showed a login or a bot check instead of the content. Try a public page, or run the checker from the pack while logged in.',
    timeout: 'The page took longer than 45 seconds to load, so we stopped. Heavy pages often pass on a second try.',
    notpage: 'That link opens a file, not a web page. Paste the address of a page.',
    capped: 'The page loads more than 15 MB, so we stopped. Try a lighter page, or run the checker from the pack in your own browser.',
    busy: 'Several checks are running right now. Try again in a minute.',
    failed: 'The check failed on our side. Try again in a minute.',
    expired: 'This result is more than 24 hours old, so we deleted it. Run the check again to get a fresh score.',
  };
  var STEP = { queued: 'Opening the page at 1280 px…', desktop: 'Opening the page at 1280 px…', phone: 'Checking at 390 px…', scoring: 'Scoring…' };
  var SEV = { blocker: 0, major: 1, minor: 2 };
  var SEV_WORD = { blocker: 'Blocker', major: 'Major', minor: 'Minor' };

  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function plural(n, one, many) { return n + ' ' + (n === 1 ? one : many); }

  // ---------- input ----------
  var PRIVATE_HOST = /^(localhost|.*\.localhost|.*\.local|.*\.internal|.*\.lan|127\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+|192\.168\.\d+\.\d+|172\.(1[6-9]|2\d|3[01])\.\d+\.\d+|169\.254\.\d+\.\d+|0\.0\.0\.0|\[.*\])$/i;
  // Returns { url } or { error }. The server checks again, including DNS.
  function normalise(raw) {
    var s = String(raw || '').trim();
    if (!s) return { error: 'empty' };
    if (!/^[a-z][a-z0-9+.-]*:\/\//i.test(s)) {
      if (/^[a-z][a-z0-9+.-]*:(?!\d+(\/|$))/i.test(s)) return { error: 'invalid' };
      s = 'https://' + s.replace(/^\/+/, '');
    }
    var u;
    try { u = new URL(s); } catch (e) { return { error: 'invalid' }; }
    if (u.protocol !== 'http:' && u.protocol !== 'https:') return { error: 'invalid' };
    if (PRIVATE_HOST.test(u.hostname)) return { error: 'private' };
    if (u.hostname.indexOf('.') < 0 || /\s/.test(s)) return { error: 'invalid' };
    return { url: u.href };
  }

  function showError(code, extra) {
    var text = MSG[code] || MSG.failed;
    if (code === 'http') text = 'The page answered with error ' + extra.status + ', so there was nothing to check. Open the link yourself to make sure it works.';
    if (code === 'rate_limit') {
      var t = new Date(extra.retryAt);
      var hhmm = isNaN(t) ? 'in an hour' : t.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
      text = 'You have run ' + (extra.limit || 10) + ' checks in the last hour. The next one is available at ' + hhmm + '.';
    }
    err.textContent = text;
    var fieldProblem = code === 'empty' || code === 'invalid' || code === 'private';
    input.setAttribute('aria-invalid', fieldProblem ? 'true' : 'false');
  }
  function clearError() { err.textContent = ''; input.removeAttribute('aria-invalid'); }

  input.addEventListener('blur', function () {
    if (!input.value.trim() || busy()) return;
    var n = normalise(input.value);
    if (n.url) { input.value = n.url; clearError(); } else showError(n.error);
  });

  // ---------- running ----------
  function busy() { return go.getAttribute('aria-disabled') === 'true'; }
  function setBusy(on) {
    if (on) { go.style.width = go.offsetWidth + 'px'; go.textContent = 'Checking…'; go.setAttribute('aria-disabled', 'true'); cancel.hidden = false; }
    else { go.textContent = 'Check page'; go.style.width = ''; go.removeAttribute('aria-disabled'); cancel.hidden = true; }
  }

  form.addEventListener('submit', function (e) {
    e.preventDefault();
    if (busy()) return;
    var n = normalise(input.value);
    if (n.error) { showError(n.error); input.focus(); return; }
    input.value = n.url;
    clearError();
    start(n.url);
  });

  cancel.addEventListener('click', function () {
    run++;
    setBusy(false);
    st.textContent = 'Check cancelled. Your link is still in the field.';
    input.focus();
  });

  function start(url) {
    var my = ++run;
    setBusy(true);
    st.textContent = STEP.desktop;
    fetch(API, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ url: url }) })
      .then(function (r) { return r.json().then(function (b) { return { status: r.status, body: b }; }); })
      .then(function (r) {
        if (my !== run) return;
        if (r.status === 429) return fail(r.body.error || 'rate_limit', r.body);
        if (r.status >= 400 || !r.body.id) return fail(r.body.error || 'failed', r.body);
        poll(r.body.id, my, Date.now());
      })
      .catch(function () { if (my === run) fail('failed'); });
  }

  function poll(id, my, t0) {
    fetch(API + '/' + encodeURIComponent(id), { cache: 'no-store' })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        if (my !== run) return;
        if (j.error === 'expired' && !j.status) return fail('expired');
        if (j.status === 'done') { setBusy(false); st.textContent = 'Done. The result is below.'; show(j, true); return; }
        if (j.status === 'error') return fail(j.error.code === 'cancelled' ? 'failed' : j.error.code, j.error);
        st.textContent = STEP[j.step] || STEP.desktop;
        if (Date.now() - t0 > 120000) return fail('failed');
        setTimeout(function () { poll(id, my, t0); }, 1000);
      })
      .catch(function () { if (my === run) fail('failed'); });
  }

  function fail(code, extra) {
    setBusy(false);
    st.textContent = '';
    showError(code, extra || {});
    input.focus();
  }

  // ---------- result ----------
  function band(score) { return score >= 85 ? 'high' : score >= 70 ? 'mid' : 'low'; }
  function grade(score) { return score >= 85 ? 'Clean' : score >= 70 ? 'Some slop' : score >= 50 ? 'Sloppy' : 'Pure slop'; }

  function title(f) {
    var n = f.count, r = f.rule || '';
    switch (f.id) {
      case 'C1': { var m = /(\d+) of (\d+)/.exec(f.message); return f.status === 'fail' && m ? m[1] + ' of ' + m[2] + (m[1] === '1' ? ' text elements is' : ' text elements are') + ' below 4.5:1' : 'Text on images or gradients'; }
      case 'C2': return 'Field borders are too faint to see';
      case 'L4': return 'The page scrolls sideways';
      case 'A1': return 'Keyboard focus is invisible';
      case 'A2': return 'Missing landmarks, button names or alt text';
      case 'H1': return n + ' filled primary buttons in one view';
      case 'S3': return /^Visible labels/.test(r) ? plural(n, 'field has no visible label', 'fields have no visible label') : r;
      case 'S4': return /^Targets/.test(r) ? plural(n, 'click target is', 'click targets are') + ' smaller than 24 × 24 px' : r;
      case 'T1': return /^Two type/.test(r) ? n + ' font families on one page' : r;
      case 'L1': return /spacing scale/i.test(r) ? 'Spacing is off the 4 px scale' : r;
      case 'T2': return /^Body text/.test(r) ? 'Body text is smaller than 14 px' : /^Line height/.test(r) ? 'Line height is outside 1.45–1.65' : r;
      case 'T3': return 'Headings and buttons in Title Case';
      case 'W1': return plural(n, 'hype word', 'hype words');
      case 'W2': return /^Errors/.test(r) ? 'Vague error messages' : r;
      case 'W4': return 'Proof with no source';
      case 'M2': return 'Animations ignore the reduced-motion setting';
      case 'M3': return 'Decorative animation that never stops';
      case 'X1': return /gradient text/i.test(r) ? 'Gradient text' : 'Purple and pink gradients';
      case 'X2': return 'Emoji in headings, buttons or navigation';
      case 'X3': return 'Glass, blur or glow effects';
      case 'X6': return /inside cards/.test(r) ? 'Cards inside cards' : r;
      default: return r;
    }
  }

  // Evidence from the checker. Quoted page text goes inside <q>, so hype words and
  // error copy we repeat back are not counted against this page.
  function evidence(f) {
    if (/^W[124]$/.test(f.id)) {
      var i = f.message.indexOf(': ');
      if (i > 0) {
        var items = f.message.slice(i + 2).replace(/\.$/, '').split(/,\s*/);
        return esc(f.message.slice(0, i + 1)) + ' ' + items.map(function (w) { return '<q>' + esc(w) + '</q>'; }).join(', ') + '.';
      }
    }
    var src = (f.id === 'A2' || f.id === 'T1' || !f.examples || !f.examples.length) ? f.message : f.examples[0];
    return esc(src).replace(/&quot;([^&]*?)&quot;/g, '<q>$1</q>');
  }

  function merge(result) {
    var seen = {}, out = [];
    (result.desktop.findings || []).forEach(function (f) { seen[f.id + '|' + f.rule] = 1; out.push(f); });
    (result.phone.findings || []).forEach(function (f) {
      if (seen[f.id + '|' + f.rule]) return;
      out.push(Object.assign({}, f, { phoneOnly: true }));
    });
    out.sort(function (a, b) {
      return (SEV[a.severity] - SEV[b.severity]) || ((a.status === 'fail' ? 0 : 1) - (b.status === 'fail' ? 0 : 1)) || ((b.count || 0) - (a.count || 0));
    });
    return out;
  }

  function row(f, k) {
    return '<li><p class="sev ' + esc(f.severity) + '">' + SEV_WORD[f.severity] + '<span>Rule ' + esc(f.id) + (f.phoneOnly ? ', phone' : '') + '</span></p><div>' +
      '<h4>' + esc(title(f)) + '</h4>' +
      '<p>' + evidence(f) + '</p>' +
      (f.status === 'warn' ? '<p class="eye">Check this one by eye.</p>' : '') +
      (f.tell ? '<div class="fix"><p><b>Tell your agent:</b> <q class="tell" id="tell-' + k + '">' + esc(f.tell) + '</q></p><button class="copy" type="button" data-copy="tell-' + k + '" data-rule="' + esc(f.id) + '">Copy<span class="vh"> the line for rule ' + esc(f.id) + '</span></button></div>' : '') +
      '</div></li>';
  }

  function fmtDate(iso) {
    var d = new Date(iso);
    var mon = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][d.getUTCMonth()];
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getUTCDate() + ' ' + mon + ' ' + d.getUTCFullYear() + ', ' + p(d.getUTCHours()) + ':' + p(d.getUTCMinutes());
  }

  var current = null;
  function show(job, fromRun) {
    var r = job.result;
    current = job;
    var low = Math.min(r.desktop.score, r.phone.score);
    var clean = low >= 85;
    $('res-h').textContent = 'This page scores ' + low + ' out of\u00a0100' + (clean ? '. The script found little to fix.' : '');
    [['sc-d', r.desktop.score], ['sc-p', r.phone.score]].forEach(function (x) {
      var el = $(x[0]);
      el.className = 'sc ' + band(x[1]);
      el.querySelector('.big span').textContent = x[1];
      el.querySelector('.gr').textContent = grade(x[1]);
    });
    var d = r.desktop.findings || [];
    var all = merge(r);
    var meta = 'Checked ' + fmtDate(job.createdAt) + ' UTC.';
    if (!all.length) meta += ' No findings at either width.';
    else if (d.length) {
      var c = { blocker: 0, major: 0, minor: 0 };
      d.forEach(function (f) { c[f.severity]++; });
      var parts = [];
      if (c.blocker) parts.push(plural(c.blocker, 'blocker', 'blockers'));
      if (c.major) parts.push(c.major + ' major');
      if (c.minor) parts.push(c.minor + ' minor');
      meta += ' ' + plural(d.length, 'finding', 'findings') + ' at desktop width: ' + parts.join(', ') + '.';
    } else meta += ' No findings at desktop width.';
    $('res-meta').textContent = meta + ' Page: ' + (r.finalUrl || r.url);

    var html = '';
    if (all.length) {
      html += '<h3 class="list">' + (clean ? 'Small things to fix' : 'Fix these first') + '</h3><ol class="top">' + all.slice(0, 5).map(row).join('') + '</ol>';
      if (all.length > 5) {
        html += '<details class="more"><summary>' + plural(all.length - 5, 'more finding', 'more findings') + '</summary><ol class="top">' + all.slice(5).map(function (f, i) { return row(f, i + 5); }).join('') + '</ol></details>';
      }
    }
    $('res-list').innerHTML = html;

    $('br-h').textContent = clean ? 'The script checked 25 rules. 15 need a person.' : '15 rules a script cannot check';
    $('br-p').textContent = clean
      ? 'A clean score means the measurable half passes. The other half (hierarchy, states, keyboard use, and whether the page could belong to anyone else) needs a person, or an agent that has the rules. The pack has both the rules and the manual checks.'
      : 'Hierarchy, the first five seconds, empty and error states, keyboard use, and whether the page could belong to any other product. The pack shows how to check each one in a minute or two, and gives your agent the rules before it writes the page.';

    res.hidden = false;
    if (!input.value) input.value = r.url;
    try { history.replaceState(null, '', location.pathname + '?r=' + encodeURIComponent(job.id)); } catch (e) { /* file:// */ }
    if (fromRun) $('res-h').focus();
  }

  // ---------- copy ----------
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (ok, no) {
      var t = document.createElement('textarea');
      t.value = text; t.setAttribute('readonly', ''); t.style.position = 'fixed'; t.style.opacity = '0';
      document.body.appendChild(t); t.select();
      try { document.execCommand('copy') ? ok() : no(); } catch (e) { no(e); }
      t.remove();
    });
  }
  function flash(btn, label, done, announce) {
    copied.textContent = announce;
    var html = btn.innerHTML;
    btn.textContent = done;
    setTimeout(function () { btn.innerHTML = html; copied.textContent = ''; }, 2000);
  }
  res.addEventListener('click', function (e) {
    var b = e.target.closest('button.copy');
    if (!b) return;
    copyText($(b.getAttribute('data-copy')).textContent).then(function () { flash(b, 'Copy', 'Copied', 'Copied the line for rule ' + b.getAttribute('data-rule') + '.'); });
  });
  $('share').addEventListener('click', function () {
    var b = this;
    copyText(location.origin + location.pathname + '?r=' + encodeURIComponent(current.id)).then(function () { flash(b, 'Copy link to this result', 'Link copied', 'Link copied.'); });
  });
  $('again').addEventListener('click', function () {
    res.hidden = true; current = null; input.value = ''; st.textContent = ''; clearError();
    try { history.replaceState(null, '', location.pathname); } catch (e) { /* ignore */ }
    input.focus();
  });

  // ---------- shared links: ?r=<id> shows a stored result, ?url= fills the field ----------
  var q = new URLSearchParams(location.search);
  if (q.get('url')) input.value = q.get('url');
  var rid = q.get('r');
  if (rid && /^[A-Za-z0-9_-]{6,32}$/.test(rid)) {
    st.textContent = 'Loading the result…';
    fetch(API + '/' + rid, { cache: 'no-store' }).then(function (r) { return r.json(); }).then(function (j) {
      st.textContent = '';
      if (j.status === 'done') { input.value = j.result.url; show(j, false); }
      else if (j.status === 'error') showError(j.error.code, j.error);
      else if (j.status) { input.value = j.url; var my = ++run; setBusy(true); poll(rid, my, Date.now()); }
      else showError('expired');
    }).catch(function () { st.textContent = ''; showError('failed'); });
  }
})();
