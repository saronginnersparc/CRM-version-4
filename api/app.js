// Plain Node.js Vercel endpoint that renders Index.html and resolves
// Apps Script <?!= include('...') ?> partials using plain HTML files.
const fs = require('fs');
const path = require('path');

function readHtml(name) {
  const safeName = String(name || '').replace(/[^a-zA-Z0-9_.-]/g, '');
  const filePath = path.join(process.cwd(), `${safeName}.html`);
  if (!fs.existsSync(filePath)) return `<!-- Missing partial: ${safeName}.html -->`;
  return fs.readFileSync(filePath, 'utf8');
}

function resolveIncludes(html, depth = 0) {
  if (depth > 3) return html;
  const cleaned = html.replace(/<!--[\s\S]*?-->/g, '');
  return cleaned.replace(/<\?!=\s*include\(['"]([^'"]+)['"]\);\s*\?>/g, (_, name) => {
    return resolveIncludes(readHtml(name), depth + 1);
  });
}

const RPC_BRIDGE_SCRIPT = `<script>
(function () {
  if (window.google && window.google.script && window.google.script.run) return;
  function makeRunner(okFn, failFn, userObj) {
    var api = {
      withSuccessHandler: function (fn) { return makeRunner(fn, failFn, userObj); },
      withFailureHandler: function (fn) { return makeRunner(okFn, fn, userObj); },
      withUserObject: function (obj) { return makeRunner(okFn, failFn, obj); }
    };
    return new Proxy(api, {
      get: function (target, prop) {
        if (prop in target) return target[prop];
        return function () {
          var args = Array.prototype.slice.call(arguments);
          fetch('/api/rpc', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ method: String(prop), args: args })
          })
          .then(function (r) {
            return r.text().then(function (txt) {
              try {
                return JSON.parse(txt);
              } catch (parseErr) {
                var preview = String(txt || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 120);
                throw new Error('Server returned non-JSON (HTTP ' + r.status + ')' + (preview ? ': ' + preview : ''));
              }
            });
          })
          .then(function (payload) {
            if (payload && payload.__rpcError) {
              if (typeof failFn === 'function') failFn(new Error(payload.__rpcError), userObj);
            } else if (typeof okFn === 'function') {
              okFn(payload.result, userObj);
            }
          })
          .catch(function (err) {
            if (typeof failFn === 'function') failFn(err, userObj);
            else console.error('RPC error:', err);
          });
        };
      }
    });
  }
  window.google = {
    script: {
      get run() { return makeRunner(null, null, undefined); }
    }
  };
})();
</script>`;

module.exports = function handler(req, res) {
  try {
    const raw = readHtml('Index');
    let html = resolveIncludes(raw);
    html = html.replace('<head>', `<head>\n${RPC_BRIDGE_SCRIPT}`);
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).send(html);
  } catch (err) {
    res.status(500).send('Failed to load CRM: ' + err.message);
  }
};
