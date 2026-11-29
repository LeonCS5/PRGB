// A message for the case where the app never starts: a core file did not download (the network dropped, a deploy
// removed it) or the download hangs. Without this the page stays blank and nothing says why. React replaces the
// whole #boot-fallback element when it mounts, so once the app is up this script has nothing left to do.
// A classic script in its own file because the CSP allows no inline script.
(function () {
  var SLOW_MS = 1500; // a load faster than this never sees the message: no flash on a good connection
  var STUCK_MS = 12000;
  var failed = false;

  function box() { return document.getElementById('boot-fallback'); }
  function find(name) { var root = box(); return root ? root.querySelector('[data-boot-' + name + ']') : null; }

  function show(text, withAction) {
    var root = box();
    if (!root) return; // already mounted
    var message = find('text');
    var action = find('reload');
    if (message) message.textContent = text;
    if (action) action.hidden = !withAction;
    root.hidden = false;
  }

  function fail() {
    if (failed || !box()) return;
    failed = true;
    show('Não deu para carregar o PRGB. Verifique a conexão e recarregue.', true);
  }

  // A <script> that fails to download fires "error" on itself, which does not bubble: only the capture phase sees it
  window.addEventListener('error', function (event) {
    var target = event.target;
    if (target && target.tagName === 'SCRIPT' && typeof target.src === 'string' && target.src.indexOf('/assets/') > -1) fail();
  }, true);

  document.addEventListener('click', function (event) {
    var target = event.target;
    if (target && target.closest && target.closest('[data-boot-reload]')) window.location.reload();
  });

  setTimeout(function () { if (!failed) show('Carregando o PRGB…', false); }, SLOW_MS);
  setTimeout(function () { if (!failed && box()) { failed = true; show('O PRGB está demorando para carregar. Verifique a conexão e recarregue.', true); } }, STUCK_MS);
})();
