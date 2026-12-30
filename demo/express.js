// Уменьшенный express: только то, что использует server/index.js
def.express = function (module) {
  const compile = (path) => {
    const keys = [];
    return { keys, re: new RegExp('^' + path.replace(/:(\w+)/g, (_, k) => { keys.push(k); return '([^/]+)'; }) + '$') };
  };
  function Router() {
    const layers = [];
    const router = async (req, res, next) => {
      const url = req.path;
      for (const l of layers) {
        if (res.done) return;
        if (l.prefix !== undefined) { if (!url.startsWith(l.prefix)) continue; req.path = url.slice(l.prefix.length) || '/'; }
        else {
          const m = l.method === req.method && url.match(l.re);
          if (!m) continue;
          req.params = Object.fromEntries(l.keys.map((k, i) => [k, decodeURIComponent(m[i + 1])]));
        }
        let go = true;
        for (const h of l.handlers) { go = false; await h(req, res, () => { go = true; }); if (!go) break; }
        req.path = url;
        if (!go) return;
      }
      next?.();
    };
    router.use = (...a) => {
      const prefix = typeof a[0] === 'string' ? a.shift() : '';
      if (a[0].length === 4) router.onError = a[0]; else layers.push({ prefix, handlers: a });
    };
    for (const m of ['get', 'post', 'patch', 'delete']) router[m] = (path, ...handlers) => layers.push({ method: m.toUpperCase(), ...compile(path), handlers });
    router.set = () => {};
    return router;
  }
  const pass = () => (req, res, next) => next();
  module.exports = Object.assign(Router, { Router, json: pass, static: pass });
};
