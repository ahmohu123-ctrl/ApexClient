'use strict';
// A server card is only worth showing if the numbers come from the server. This speaks
// the same status protocol the game speaks (handshake, status request, JSON back), so
// the ping is the round trip to that server and the player count is the one it reports
// about itself - not a cached figure from a list somewhere.
const net = require('net');

function varInt(n) {
  const out = [];
  let v = n;
  do {
    let b = v & 0x7f;
    v >>>= 7;
    if (v !== 0) b |= 0x80;
    out.push(b);
  } while (v !== 0);
  return Buffer.from(out);
}

function varIntFrom(buf, offset) {
  let value = 0;
  let shift = 0;
  let pos = offset;
  while (pos < buf.length) {
    const b = buf[pos];
    value |= (b & 0x7f) << shift;
    pos += 1;
    if ((b & 0x80) === 0) return { value, size: pos - offset };
    shift += 7;
    if (shift > 35) break;
  }
  return null;
}

function stringField(s) {
  const b = Buffer.from(s, 'utf8');
  return Buffer.concat([varInt(b.length), b]);
}

function statusPacket(host, port) {
  const handshake = Buffer.concat([
    varInt(0x00),
    varInt(767), // a protocol number the server answers regardless of
    stringField(host),
    Buffer.from([(port >> 8) & 0xff, port & 0xff]),
    varInt(0x01)
  ]);
  const handshakeFrame = Buffer.concat([varInt(handshake.length), handshake]);
  const request = Buffer.concat([varInt(0x01), varInt(0x00)]);
  const requestFrame = Buffer.concat([varInt(request.length), request]);
  return Buffer.concat([handshakeFrame, requestFrame]);
}

function cleanMotd(desc) {
  if (!desc) return '';
  if (typeof desc === 'string') return desc;
  const parts = [];
  const walk = (d) => {
    if (!d) return;
    if (typeof d === 'string') { parts.push(d); return; }
    if (d.text) parts.push(d.text);
    if (Array.isArray(d.extra)) d.extra.forEach(walk);
  };
  walk(desc);
  return parts.join('').replace(/§[0-9a-fk-or]/gi, '').trim();
}

/**
 * @returns {Promise<{ok:boolean, ms?:number, players?:{online:number,max:number}, version?:string, motd?:string, error?:string}>}
 */
function ping(address, { timeout = 5000 } = {}) {
  return new Promise((resolve) => {
    const cleaned = String(address || '').trim().replace(/^minecraft:\/\//i, '');
    const [host, portText] = cleaned.split(':');
    const port = parseInt(portText, 10) || 25565;
    if (!host) return resolve({ ok: false, error: 'no address' });
    const started = Date.now();
    let settled = false;
    const done = (val) => { if (!settled) { settled = true; try { socket.destroy(); } catch (e) {} resolve(val); } };
    const socket = net.connect({ host, port });
    socket.setTimeout(timeout);
    let buf = Buffer.alloc(0);
    socket.on('connect', () => {
      try { socket.write(statusPacket(host, port)); } catch (e) { done({ ok: false, error: e.message }); }
    });
    socket.on('data', (chunk) => {
      buf = Buffer.concat([buf, chunk]);
      const len = varIntFrom(buf, 0);
      if (!len) return;
      if (buf.length < len.size + len.value) return;
      const body = buf.slice(len.size, len.size + len.value);
      const id = varIntFrom(body, 0);
      if (!id || id.value !== 0x00) return done({ ok: false, error: 'unexpected packet' });
      const strLen = varIntFrom(body, id.size);
      if (!strLen) return done({ ok: false, error: 'short packet' });
      const json = body.slice(id.size + strLen.size, id.size + strLen.size + strLen.value).toString('utf8');
      try {
        const status = JSON.parse(json);
        done({
          ok: true,
          ms: Date.now() - started,
          players: status.players ? { online: status.players.online || 0, max: status.players.max || 0 } : null,
          version: (status.version && status.version.name) || null,
          motd: cleanMotd(status.description)
        });
      } catch (e) {
        done({ ok: false, error: 'could not read the status' });
      }
    });
    socket.on('timeout', () => done({ ok: false, error: 'no answer in ' + Math.round(timeout / 1000) + 's' }));
    socket.on('error', (e) => done({ ok: false, error: e.code || e.message }));
    socket.on('close', () => done({ ok: false, error: 'closed before answering' }));
  });
}

module.exports = { ping };
