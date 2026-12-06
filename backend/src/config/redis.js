const { createClient } = require('redis');

const memoryLocks = new Map();

const fallbackClient = {
  isOpen: true,
  async set(key, value, opts = {}) {
    if (opts.NX && memoryLocks.has(key)) return null;
    memoryLocks.set(key, value);
    if (opts.EX) {
      setTimeout(() => memoryLocks.delete(key), opts.EX * 1000);
    }
    return 'OK';
  },
  async del(key) {
    memoryLocks.delete(key);
    return 1;
  },
};

let client = fallbackClient;

if (process.env.REDIS_URL) {
  const realClient = createClient({ url: process.env.REDIS_URL });
  realClient.on('error', (err) => {
    console.warn('Redis unavailable, using in-memory lock fallback:', err.message);
  });
  (async () => {
    try {
      await realClient.connect();
      client = realClient;
    } catch (_) {
      client = fallbackClient;
    }
  })();
}

module.exports = new Proxy({}, {
  get(_, prop) {
    return client[prop].bind(client);
  },
});
