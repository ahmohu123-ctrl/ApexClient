const { ping } = require('./electron/servers.js');
(async () => {
  const targets = ['ahmedparty.enderman.cloud:26575', 'mc.hypixel.net', 'play.pika-network.net', 'this-does-not-exist.invalid'];
  for (const t of targets) {
    const r = await ping(t, { timeout: 6000 });
    console.log(t.padEnd(34), JSON.stringify(r));
  }
})();
