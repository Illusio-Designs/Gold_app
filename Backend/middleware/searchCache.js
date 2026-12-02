const cache = new Map();
module.exports = function searchCache(req, res, next) {
  const query = String(req.query.query || '').trim().toLowerCase();
  if (!query) return next();
  const key = `${req.path}:${query}:${req.headers.authorization ? 'auth' : 'public'}`;
  const hit = cache.get(key);
  if (hit && hit.expires > Date.now()) return res.json(hit.body);
  const originalJson = res.json.bind(res);
  res.json = body => {
    if (res.statusCode === 200 && body?.success) {
      cache.set(key, { body, expires: Date.now() + 1500 });
      if (cache.size > 300) cache.delete(cache.keys().next().value);
    }
    return originalJson(body);
  };
  next();
};
