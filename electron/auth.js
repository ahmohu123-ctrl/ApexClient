'use strict';
/* Microsoft account sign-in for Apex Client.

   OAuth 2.0 device authorization grant (the same shape Prism uses), then the
   Xbox Live -> XSTS -> Minecraft Services chain, then the player's profile.

   Nothing here is hardcoded to another launcher: the client id comes from
   electron/config.json (or APEX_MS_CLIENT_ID in the environment). With no id
   set, sign-in reports that plainly instead of failing somewhere deep.

   Tokens are stored encrypted with the OS keychain through Electron's
   safeStorage. If the OS offers no encryption, the file is written 0600 and
   flagged, and the app says so rather than pretending it is protected. */

const fs = require('fs');
const path = require('path');
const { safeStorage } = require('electron');

const DEVICE_CODE_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/devicecode';
const TOKEN_URL = 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token';
const SCOPE = 'XboxLive.signin offline_access';
const XBL_URL = 'https://user.auth.xboxlive.com/user/authenticate';
const XSTS_URL = 'https://xsts.auth.xboxlive.com/xsts/authorize';
const MC_LOGIN_URL = 'https://api.minecraftservices.com/authentication/login_with_xbox';
const MC_PROFILE_URL = 'https://api.minecraftservices.com/minecraft/profile';

const PLACEHOLDER = 'MICROSOFT_CLIENT_ID';

class AuthError extends Error {}

// Where the Azure client id can come from, highest priority first:
//   1. %APPDATA%\ApexClient\config.json  (set from Settings, no rebuild needed)
//   2. APEX_MS_CLIENT_ID                  (set by CI when the repo has the secret)
//   3. electron/config.json               (baked into the build)
function userConfigPath(baseDir) {
  return path.join(baseDir || '', 'config.json');
}

function readUserConfig(baseDir) {
  try {
    const raw = JSON.parse(fs.readFileSync(userConfigPath(baseDir), 'utf8'));
    return raw && typeof raw === 'object' ? raw : {};
  } catch (e) { return {}; }
}

function readConfig(baseDir) {
  const file = path.join(__dirname, 'config.json');
  let cfg = {};
  try { cfg = JSON.parse(fs.readFileSync(file, 'utf8')); } catch (e) { cfg = {}; }
  const mine = readUserConfig(baseDir);
  const id = String(mine.microsoftClientId || process.env.APEX_MS_CLIENT_ID || cfg.microsoftClientId || '').trim();
  const source = mine.microsoftClientId ? 'settings' : (process.env.APEX_MS_CLIENT_ID ? 'environment' : (cfg.microsoftClientId && cfg.microsoftClientId !== PLACEHOLDER ? 'build' : 'none'));
  return { microsoftClientId: id, configured: !!id && id !== PLACEHOLDER, source };
}

// Save a client id from the Settings screen. Takes effect on the next sign-in
// attempt; nothing is rebuilt.
function writeClientId(baseDir, id) {
  const clean = String(id || '').trim();
  if (!clean) {
    // an empty value clears the override and the build/env value takes over
    const file = userConfigPath(baseDir);
    const current = readUserConfig(baseDir);
    delete current.microsoftClientId;
    try { fs.writeFileSync(file, JSON.stringify(current, null, 2)); } catch (e) { /* nothing saved yet */ }
    return { ok: true, cleared: true, file };
  }
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(clean)) {
    throw new Error('That does not look like an Azure application (client) id - it should look like 00000000-0000-0000-0000-000000000000.');
  }
  const file = userConfigPath(baseDir);
  const current = readUserConfig(baseDir);
  current.microsoftClientId = clean;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(current, null, 2));
  return { ok: true, file };
}

// No fetch had a deadline. On a bad line the sign-in sat on a request that would
// never answer, with no message and no way out.
function withTimeout(ms) {
  const c = new AbortController();
  const t = setTimeout(() => c.abort(), ms);
  return { signal: c.signal, done: () => clearTimeout(t) };
}

async function postForm(url, body) {
  const guard = withTimeout(20000);
  const res = await fetch(url, { signal: guard.signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' },
    body: new URLSearchParams(body).toString()
  });
  const text = await res.text();
  guard.done();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }
  return { status: res.status, ok: res.ok, data };
}

async function postJson(url, body) {
  const guard = withTimeout(20000);
  const res = await fetch(url, { signal: guard.signal,
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(body)
  });
  const text = await res.text();
  guard.done();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }
  return { status: res.status, ok: res.ok, data };
}

async function getJson(url, token) {
  const guard = withTimeout(20000);
  const res = await fetch(url, { signal: guard.signal, headers: { Authorization: 'Bearer ' + token, Accept: 'application/json' } });
  const text = await res.text();
  guard.done();
  let data = {};
  try { data = text ? JSON.parse(text) : {}; } catch (e) { data = { raw: text }; }
  return { status: res.status, ok: res.ok, data };
}

class Auth {
  constructor({ baseDir }) {
    this.baseDir = baseDir;
    this.file = path.join(baseDir, 'account.enc');
    this.account = null;
    this.pending = null;   // { cancelled, deviceCode, interval, expiresAt }
    this.load();
  }

  config() { return readConfig(this.baseDir); }

  // ------------------------------------------------------------------ store
  load() {
    try {
      if (!fs.existsSync(this.file)) return null;
      const raw = JSON.parse(fs.readFileSync(this.file, 'utf8'));
      let json = null;
      if (raw.enc && safeStorage.isEncryptionAvailable()) {
        json = safeStorage.decryptString(Buffer.from(raw.data, 'base64'));
      } else if (raw.plain) {
        json = Buffer.from(raw.data, 'base64').toString('utf8');
      }
      if (!json) return null;
      this.account = JSON.parse(json);
      return this.account;
    } catch (e) {
      this.account = null;
      return null;
    }
  }

  save() {
    if (!this.account) return;
    fs.mkdirSync(this.baseDir, { recursive: true });
    const json = JSON.stringify(this.account);
    let payload;
    if (safeStorage.isEncryptionAvailable()) {
      payload = { enc: true, data: safeStorage.encryptString(json).toString('base64') };
    } else {
      payload = { plain: true, data: Buffer.from(json, 'utf8').toString('base64') };
    }
    fs.writeFileSync(this.file, JSON.stringify(payload), { mode: 0o600 });
    try { fs.chmodSync(this.file, 0o600); } catch (e) {}
  }

  publicAccount() {
    if (!this.account) return null;
    return {
      type: 'msa',
      name: this.account.name,
      uuid: this.account.uuid,
      skin: this.account.skin || null,
      skinFull: this.account.skinFull || null,
      encrypted: safeStorage.isEncryptionAvailable()
    };
  }

  // ------------------------------------------------------------- token use
  async current() {
    if (!this.account) return null;
    const soon = Date.now() > (this.account.expiresAt || 0) - 5 * 60 * 1000;
    if (soon && this.account.refreshToken) {
      try {
        await this.refresh();
      } catch (e) {
        // Handing out a token we know has expired starts the game and moves the
        // failure inside Minecraft, where he sees a kick instead of a reason.
        if (Date.now() > (this.account.expiresAt || 0)) {
          throw new AuthError('Your Microsoft session expired and could not be renewed. Sign in again.');
        }
      }
    }
    return this.publicAccount();
  }

  async token() {
    const acc = await this.current();
    if (!acc) throw new AuthError('No Microsoft account is signed in.');
    return { accessToken: this.account.accessToken, uuid: this.account.uuid, name: this.account.name };
  }

  async refresh() {
    const cfg = this.config();
    const res = await postForm(TOKEN_URL, {
      client_id: cfg.microsoftClientId,
      grant_type: 'refresh_token',
      refresh_token: this.account.refreshToken,
      scope: SCOPE
    });
    if (!res.ok) throw new AuthError('Microsoft refresh failed: ' + (res.data.error_description || res.data.error || res.status));
    await this.completeMinecraft(res.data);
    return this.publicAccount();
  }

  async signOut() {
    this.account = null;
    this.cancel();
    try { fs.unlinkSync(this.file); } catch (e) {}
  }

  cancel() {
    if (this.pending) this.pending.cancelled = true;
    this.pending = null;
  }

  // --------------------------------------------------------- device flow
  async begin(onEvent) {
    const cfg = this.config();
    if (!cfg.configured) {
      throw new AuthError(
        'Microsoft sign-in needs your own app id first: Settings -> Microsoft app id, paste the Application (client) id ' +
        'of an Azure app you own (portal.azure.com -> App registrations -> your app), allow public client flows, ' +
        'then sign in again.'
      );
    }
    this.cancel();
    const res = await postForm(DEVICE_CODE_URL, {
      client_id: cfg.microsoftClientId,
      scope: SCOPE
    });
    if (!res.ok) {
      throw new AuthError('Microsoft did not hand out a device code: ' +
        (res.data.error_description || res.data.error || res.status));
    }
    const d = res.data;
    const pending = {
      cancelled: false,
      deviceCode: d.device_code,
      interval: Math.max(2, d.interval || 5),
      expiresAt: Date.now() + (d.expires_in || 900) * 1000
    };
    this.pending = pending;
    this.poll(pending, onEvent).catch((err) => {
      if (onEvent) onEvent({ state: 'error', message: err.message });
    });
    return {
      ok: true,
      userCode: d.user_code,
      verificationUri: d.verification_uri,
      expiresIn: d.expires_in || 900
    };
  }

  async poll(pending, onEvent) {
    const cfg = this.config();
    let interval = pending.interval;
    while (!pending.cancelled && Date.now() < pending.expiresAt) {
      await new Promise((r) => setTimeout(r, interval * 1000));
      if (pending.cancelled) return;
      const res = await postForm(TOKEN_URL, {
        client_id: cfg.microsoftClientId,
        grant_type: 'urn:ietf:params:oauth:grant-type:device_code',
        device_code: pending.deviceCode
      });
      if (res.ok && res.data.access_token) {
        await this.completeMinecraft(res.data);
        this.pending = null;
        if (onEvent) onEvent({ state: 'ok', account: this.publicAccount() });
        return;
      }
      const err = res.data.error;
      if (err === 'authorization_pending') continue;
      if (err === 'slow_down') { interval += 5; continue; }
      if (err === 'expired_token') throw new AuthError('The code expired before it was used. Start again to get a new one.');
      if (err === 'authorization_declined') throw new AuthError('The sign-in was declined in the browser.');
      throw new AuthError('Microsoft sign-in failed: ' + (res.data.error_description || err || res.status));
    }
    if (!pending.cancelled) throw new AuthError('The code expired before it was used. Start again to get a new one.');
  }

  // ------------------------------------------------- xbox -> minecraft chain
  async completeMinecraft(tokenResponse) {
    const msa = tokenResponse.access_token;
    const xbl = await postJson(XBL_URL, {
      Properties: { AuthMethod: 'RPS', SiteName: 'user.auth.xboxlive.com', RpsTicket: 'd=' + msa },
      RelyingParty: 'http://auth.xboxlive.com',
      TokenType: 'JWT'
    });
    if (!xbl.ok) throw new AuthError('Xbox Live rejected the Microsoft token (' + xbl.status + ').');
    const xblToken = xbl.data.Token;
    const uhs = xbl.data.DisplayClaims && xbl.data.DisplayClaims.xui && xbl.data.DisplayClaims.xui[0]
      ? xbl.data.DisplayClaims.xui[0].uhs : null;

    const xsts = await postJson(XSTS_URL, {
      Properties: { SandboxId: 'RETAIL', UserTokens: [xblToken] },
      RelyingParty: 'rp://api.minecraftservices.com/',
      TokenType: 'JWT'
    });
    if (!xsts.ok) {
      const code = xsts.data && xsts.data.XErr;
      if (code === 2148916233) throw new AuthError('This Microsoft account has no Xbox profile yet. Sign in once at xbox.com, then try again.');
      if (code === 2148916238) throw new AuthError('This is a child account. An adult has to add it to a Microsoft family first.');
      if (code === 2148916227) throw new AuthError('This Microsoft account is suspended from Xbox Live.');
      throw new AuthError('Xbox Live authorisation failed (' + (code || xsts.status) + ').');
    }
    const xstsToken = xsts.data.Token;

    const mc = await postJson(MC_LOGIN_URL, { identityToken: 'XBL3.0 x=' + uhs + ';' + xstsToken });
    if (!mc.ok) throw new AuthError('Minecraft rejected the Xbox token (' + mc.status + '). Does this account own the game?');

    const prof = await getJson(MC_PROFILE_URL, mc.data.access_token);
    if (!prof.ok) {
      throw new AuthError(prof.status === 404
        ? 'This account does not own Minecraft: Java Edition.'
        : 'Could not read the Minecraft profile (' + prof.status + ').');
    }
    const skin = (prof.data.skins || [])[0];
    this.account = {
      type: 'msa',
      name: prof.data.name,
      uuid: prof.data.id,
      skin: skin && skin.url ? 'https://crafatar.com/avatars/' + prof.data.id + '?overlay&size=64' : null,
      skinFull: skin ? skin.url : null,
      accessToken: mc.data.access_token,
      refreshToken: tokenResponse.refresh_token || (this.account && this.account.refreshToken) || null,
      expiresAt: Date.now() + (mc.data.expires_in || 86400) * 1000,
      savedAt: new Date().toISOString()
    };
    this.save();
    return this.publicAccount();
  }
}

module.exports = { Auth, AuthError, readConfig, writeClientId };
