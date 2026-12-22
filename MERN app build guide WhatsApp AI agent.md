# MERN app build guide: WhatsApp AI agent

Dec 10, 2026 · @jyothiss

## What to add

Your MERN app needs eight things: login with one account per client business, WhatsApp signup, a webhook, an event worker, an AI agent, an inbox, template tools and public policy pages. The code below covers all but the policy text. The shaded boxes are what you build.

&#91;embedded content: app architecture\]

## 1. Setup

Use Node 20 or higher, MongoDB (local or Atlas) and an HTTPS tunnel.

```bash
# server
npm i express mongoose jsonwebtoken bcryptjs cookie-parser express-rate-limit helmet dotenv
# client
npm i react react-dom
npm i -D vite @vitejs/plugin-react
```

Set `"type": "commonjs"` in the server's package.json and `"type": "module"` in the client's. Add `"dev": "vite"` and `"build": "vite build"` to the client scripts.

### Folders

```text
server/
  .env
  legal/            privacy.html, terms.html, data-deletion.html
  src/
    index.js  app.js
    models/index.js
    middleware/auth.js
    routes/      auth.js onboarding.js webhook.js chats.js templates.js
    services/    crypto.js graph.js messaging.js llm.js agent.js events.js
client/
  .env  index.html  vite.config.js
  src/          main.jsx api.js
    pages/      Login.jsx Connect.jsx Inbox.jsx Templates.jsx
```

### server/.env

```bash
PORT=4000
MONGO_URI=mongodb://127.0.0.1:27017/wa_agent
APP_ID=            # App settings > Basic
APP_SECRET=        # App settings > Basic
VERIFY_TOKEN=      # any string, repeat it in the webhook settings
GRAPH_VERSION=v27.0
JWT_SECRET=        # long random string
TOKEN_KEY=         # run: openssl rand -hex 32
LLM_API_KEY=
LLM_MODEL=
```

### client/.env

```bash
VITE_APP_ID=       # your Meta app ID
VITE_CONFIG_ID=    # Facebook Login for Business configuration ID
```

Never put the app secret in the client. Keep both `.env` files out of Git.

### HTTPS on your local machine

Meta cannot reach `localhost`, and its signup popup needs HTTPS.

1. Start the server (`node src/index.js`).
2. Start a tunnel to port 5173, for example `cloudflared tunnel --url http://localhost:5173`.
3. Start the client with the tunnel's host name: `TUNNEL_HOST=abc.trycloudflare.com npm run dev`.
4. In the Meta app, add the tunnel URL to Allowed domains and Valid OAuth redirect URIs.
5. Set the webhook callback to `https://<tunnel host>/webhook` and subscribe `messages`, `account_update`, `history`, `smb_app_state_sync` and `smb_message_echoes`.

A free tunnel address changes on restart. Deploy to a permanent server before you submit for App Review.

## 2. MongoDB models

Every record carries a `tenantId`, so one client's data never mixes with another's.

### src/models/index.js

```javascript
const { Schema, model } = require('mongoose');
const ref = (name) => ({ type: Schema.Types.ObjectId, ref: name, required: true, index: true });

const Tenant = model('Tenant', new Schema({
  name: { type: String, required: true },
  businessInfo: { type: String, default: '' },          // facts the agent may use
  wabaId: { type: String, index: true },
  phoneNumberId: { type: String, unique: true, sparse: true },
  tokenEnc: { type: String, select: false },             // encrypted business token
  status: { type: String, enum: ['new', 'connected', 'disconnected'], default: 'new' },
  historyProgress: { type: Number, default: 0 },
}, { timestamps: true }));

const User = model('User', new Schema({
  tenantId: ref('Tenant'),
  email: { type: String, required: true, unique: true, lowercase: true },
  passwordHash: { type: String, required: true },
}));

const Contact = model('Contact', new Schema({
  tenantId: ref('Tenant'),
  phone: { type: String, required: true },
  name: String,
  lastInboundAt: Date,
  handoff: { type: Boolean, default: false },
  optedIn: { type: Boolean, default: false },
  optedOut: { type: Boolean, default: false },
}, { timestamps: true }).index({ tenantId: 1, phone: 1 }, { unique: true }));

const Message = model('Message', new Schema({
  tenantId: ref('Tenant'),
  phone: { type: String, required: true },
  waId: { type: String, required: true },
  direction: { type: String, enum: ['in', 'out'], required: true },
  source: { type: String, enum: ['customer', 'ai', 'agent', 'app', 'history'] },
  type: String,
  text: String,
  status: String,
  at: { type: Date, default: Date.now },
}).index({ tenantId: 1, waId: 1 }, { unique: true }).index({ tenantId: 1, phone: 1, at: -1 }));

const WebhookEvent = model('WebhookEvent', new Schema({
  field: String,
  wabaId: String,
  value: Object,
  status: { type: String, enum: ['pending', 'working', 'done', 'failed'], default: 'pending', index: true },
  error: String,
}, { timestamps: true, minimize: false }));

module.exports = { Tenant, User, Contact, Message, WebhookEvent };
```

## 3. Backend: server, login, signup, webhook

### src/index.js

```javascript
require('dotenv').config();
const mongoose = require('mongoose');
const app = require('./app');
const { startWorker } = require('./services/events');

for (const name of ['MONGO_URI', 'APP_ID', 'APP_SECRET', 'VERIFY_TOKEN', 'JWT_SECRET', 'TOKEN_KEY']) {
  if (!process.env[name]) throw new Error(`Missing ${name} in .env`);
}
mongoose.connect(process.env.MONGO_URI).then(() => {
  startWorker();
  app.listen(process.env.PORT || 4000, () => console.log('API ready'));
}).catch((e) => { console.error(e.message); process.exit(1); });
```

### src/app.js

```javascript
const express = require('express');
const helmet = require('helmet');
const cookies = require('cookie-parser');
const path = require('path');
const { requireUser } = require('./middleware/auth');

const app = express();
app.set('trust proxy', 1);
app.use(helmet({ contentSecurityPolicy: false, crossOriginOpenerPolicy: false }));  // the signup popup needs its opener
app.use(express.json({ limit: '10mb', verify: (req, res, buf) => { req.rawBody = buf; } }));
app.use(cookies());
app.use('/legal', express.static(path.join(__dirname, '../legal'), { extensions: ['html'] }));
app.use('/webhook', require('./routes/webhook'));
app.use('/api/auth', require('./routes/auth'));
app.use('/api/onboarding', require('./routes/onboarding'));
app.use('/api/chats', requireUser, require('./routes/chats'));
app.use('/api/templates', requireUser, require('./routes/templates'));
// Production: serve the built React app
const dist = path.join(__dirname, '../../client/dist');
app.use(express.static(dist));
app.get(/^\/(?!api|webhook|legal).*/, (req, res) => res.sendFile(path.join(dist, 'index.html')));

module.exports = app;
```

### src/middleware/auth.js

```javascript
const jwt = require('jsonwebtoken');

exports.requireUser = (req, res, next) => {
  try {
    req.user = jwt.verify(req.cookies.session, process.env.JWT_SECRET);
    next();
  } catch {
    res.status(401).json({ error: 'Please sign in' });
  }
};
// Turns a returned value into JSON and a thrown error into a 400
exports.route = (fn) => (req, res) => fn(req, res)
  .then((r) => { if (!res.headersSent) res.json(r ?? { ok: true }); })
  .catch((e) => res.status(400).json({ error: e.message }));
```

### src/routes/auth.js

```javascript
const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const limit = require('express-rate-limit');
const { User, Tenant } = require('../models');
const { route, requireUser } = require('../middleware/auth');

function signIn(res, user) {
  const token = jwt.sign({ userId: user._id, tenantId: user.tenantId }, process.env.JWT_SECRET, { expiresIn: '8h' });
  res.cookie('session', token, { httpOnly: true, secure: true, sameSite: 'lax', maxAge: 8 * 3600e3 });
}
router.use(limit({ windowMs: 15 * 60e3, limit: 50 }));

router.post('/register', route(async (req, res) => {
  const { email, password, businessName } = req.body;
  if (typeof email !== 'string' || typeof password !== 'string' || password.length < 10) throw new Error('Use an email and a password of 10+ characters');
  if (await User.exists({ email: email.toLowerCase() })) throw new Error('Account already exists');
  const tenant = await Tenant.create({ name: businessName });
  signIn(res, await User.create({ tenantId: tenant._id, email, passwordHash: await bcrypt.hash(password, 12) }));
}));

router.post('/login', route(async (req, res) => {
  const user = await User.findOne({ email: String(req.body.email).toLowerCase() });
  if (!user || !(await bcrypt.compare(String(req.body.password), user.passwordHash))) throw new Error('Wrong email or password');
  signIn(res, user);
}));

router.post('/logout', (req, res) => res.clearCookie('session').json({ ok: true }));
router.get('/me', requireUser, route((req) => Tenant.findById(req.user.tenantId)));
router.put('/me', requireUser, route(async (req) => {
  await Tenant.updateOne({ _id: req.user.tenantId }, { businessInfo: String(req.body.businessInfo) });
}));

module.exports = router;
```

### src/services/crypto.js

```javascript
const crypto = require('crypto');
const key = () => Buffer.from(process.env.TOKEN_KEY, 'hex');   // 32 bytes as 64 hex characters

exports.encrypt = (text) => {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', key(), iv);
  const data = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), data].map((b) => b.toString('base64')).join('.');
};

exports.decrypt = (value) => {
  const [iv, tag, data] = value.split('.').map((s) => Buffer.from(s, 'base64'));
  const d = crypto.createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(data), d.final()]).toString('utf8');
};
```

### src/services/graph.js

```javascript
const { decrypt } = require('./crypto');
const { Tenant } = require('../models');

async function graph(path, { token, body } = {}) {
  const res = await fetch(`https://graph.facebook.com/${process.env.GRAPH_VERSION || 'v27.0'}/${path}`, {
    method: body ? 'POST' : 'GET',
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || 'Graph API error');
  return json;
}

// A tenant document plus its decrypted token
async function tenantWithToken(id) {
  const tenant = await Tenant.findById(id).select('+tokenEnc');
  if (!tenant?.tokenEnc) throw new Error('WhatsApp is not connected');
  return { tenant, token: decrypt(tenant.tokenEnc) };
}

module.exports = { graph, tenantWithToken };
```

### src/routes/onboarding.js

```javascript
const router = require('express').Router();
const { Tenant } = require('../models');
const { graph } = require('../services/graph');
const { encrypt } = require('../services/crypto');
const { route, requireUser } = require('../middleware/auth');

router.post('/', requireUser, route(async (req) => {
  const { code, wabaId } = req.body;
  if (typeof code !== 'string' || !/^\d+$/.test(wabaId || '')) throw new Error('Missing signup data');
  const query = new URLSearchParams({ client_id: process.env.APP_ID, client_secret: process.env.APP_SECRET, code });
  const { access_token: token } = await graph(`oauth/access_token?${query}`);

  // The token proves access: Meta rejects this call for an account the client did not share
  const { data } = await graph(`${wabaId}/phone_numbers?fields=id,is_on_biz_app,platform_type`, { token });
  const phone = data.find((p) => p.is_on_biz_app);
  if (!phone) throw new Error('No WhatsApp Business app number found');

  await Tenant.updateOne({ _id: req.user.tenantId },
    { wabaId, phoneNumberId: phone.id, tokenEnc: encrypt(token), status: 'connected', historyProgress: 0 });
  await graph(`${wabaId}/subscribed_apps`, { token, body: {} });
  // Coexistence: no /register call. Sync must start within 24 hours and works only once.
  for (const sync_type of ['smb_app_state_sync', 'history']) {
    await graph(`${phone.id}/smb_app_data`, { token, body: { messaging_product: 'whatsapp', sync_type } });
  }
}));

module.exports = router;
```

### src/routes/webhook.js

```javascript
const router = require('express').Router();
const crypto = require('crypto');
const { WebhookEvent } = require('../models');

router.get('/', (req, res) => (process.env.VERIFY_TOKEN && req.query['hub.verify_token'] === process.env.VERIFY_TOKEN
  ? res.send(req.query['hub.challenge']) : res.sendStatus(403)));

router.post('/', async (req, res) => {
  const expected = 'sha256=' + crypto.createHmac('sha256', process.env.APP_SECRET).update(req.rawBody || '').digest('hex');
  const got = req.get('x-hub-signature-256') || '';
  if (got.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(got), Buffer.from(expected))) return res.sendStatus(401);
  try {
    const events = (req.body.entry || []).flatMap((e) => (e.changes || []).map((c) => ({ field: c.field, value: c.value, wabaId: e.id })));
    await WebhookEvent.insertMany(events);
    res.sendStatus(200);
  } catch (e) {
    console.error(e.message);
    res.sendStatus(500);   // Meta will retry
  }
});

module.exports = router;
```

### src/services/events.js

```javascript
const { Tenant, Contact, Message, WebhookEvent } = require('../models');
const agent = require('./agent');

const textOf = (m) => m.text?.body || m[m.type]?.caption || `[${m.type}]`;
const save = (doc) => Message.updateOne({ tenantId: doc.tenantId, waId: doc.waId }, { $setOnInsert: doc }, { upsert: true });
const touch = (tenantId, phone, set = {}) =>
  Contact.updateOne({ tenantId, phone }, Object.keys(set).length ? { $set: set } : { $setOnInsert: { tenantId, phone } }, { upsert: true });

async function handle({ field, wabaId, value }) {
  if (field === 'account_update') {
    const id = value.waba_info?.waba_id || wabaId;
    if (['PARTNER_REMOVED', 'ACCOUNT_OFFBOARDED'].includes(value.event)) await Tenant.updateOne({ wabaId: id }, { status: 'disconnected' });
    if (value.event === 'ACCOUNT_RECONNECTED') await Tenant.updateOne({ wabaId: id }, { status: 'connected' });
    return;
  }
  const tenant = value.metadata
    ? await Tenant.findOne({ phoneNumberId: value.metadata.phone_number_id })
    : await Tenant.findOne({ wabaId });
  if (!tenant) return;
  const tenantId = tenant._id;

  if (field === 'messages') {
    for (const s of value.statuses || []) await Message.updateOne({ tenantId, waId: s.id }, { status: s.status });
    for (const m of value.messages || []) {
      if (!m.from) continue;
      const result = await save({ tenantId, phone: m.from, waId: m.id, direction: 'in', source: 'customer',
        type: m.type, text: textOf(m), at: new Date(m.timestamp * 1000) });
      if (!result.upsertedCount) continue;   // duplicate delivery
      await touch(tenantId, m.from, { lastInboundAt: new Date(m.timestamp * 1000) });
      await agent(tenantId, m.from, m);
    }
  } else if (field === 'smb_message_echoes') {   // owner replied from the Business app
    for (const m of value.message_echoes || []) {
      if (!m.to) continue;
      await save({ tenantId, phone: m.to, waId: m.id, direction: 'out', source: 'app', type: m.type,
        text: textOf(m), at: new Date(m.timestamp * 1000) });
      await touch(tenantId, m.to, { handoff: true });
    }
  } else if (field === 'smb_app_state_sync') {   // contacts
    for (const { contact, action } of value.state_sync || []) {
      if (contact?.phone_number && action === 'add') await touch(tenantId, contact.phone_number, { name: contact.full_name });
    }
  } else if (field === 'history') {
    const ours = value.metadata.display_phone_number.replace(/\D/g, '');
    for (const part of value.history || []) {
      for (const thread of part.threads || []) {
        if (!thread.id) continue;
        await touch(tenantId, thread.id);
        for (const m of thread.messages || []) {
          await save({ tenantId, phone: thread.id, waId: m.id, direction: m.from === ours ? 'out' : 'in',
            source: 'history', type: m.type, text: textOf(m), at: new Date(m.timestamp * 1000) });
        }
      }
      if (part.metadata) await Tenant.updateOne({ _id: tenantId }, { $max: { historyProgress: part.metadata.progress } });
    }
  }
}

// Processes saved webhooks one at a time, oldest first
async function workOnce() {
  const event = await WebhookEvent.findOneAndUpdate({ status: 'pending' }, { status: 'working' }, { sort: { _id: 1 } });
  if (!event) return false;
  try {
    await handle(event);
    await WebhookEvent.updateOne({ _id: event._id }, { status: 'done' });
  } catch (e) {
    console.error(e.message);
    await WebhookEvent.updateOne({ _id: event._id }, { status: 'failed', error: e.message });
  }
  return true;
}

async function startWorker() {
  await WebhookEvent.updateMany({ status: 'working' }, { status: 'pending' });   // left over from a crash
  for (;;) {
    const worked = await workOnce().catch((e) => { console.error(e.message); return false; });
    if (!worked) await new Promise((r) => setTimeout(r, 1000));
  }
}

module.exports = { workOnce, startWorker };
```

## 4. Backend: AI agent, inbox, templates

The agent answers only from each business's own facts and hands over to a person when unsure.

### src/services/messaging.js

```javascript
const { Contact, Message } = require('../models');
const { graph, tenantWithToken } = require('./graph');

const windowOpen = (c) => !!c?.lastInboundAt && Date.now() - c.lastInboundAt < 24 * 3600e3;

async function send(tenantId, phone, payload, record) {
  const { tenant, token } = await tenantWithToken(tenantId);
  const res = await graph(`${tenant.phoneNumberId}/messages`, {
    token, body: { messaging_product: 'whatsapp', to: phone, ...payload },
  });
  return Message.create({ tenantId, phone, waId: res.messages[0].id, direction: 'out', ...record });
}

async function sendText(tenantId, phone, text, source) {
  const contact = await Contact.findOne({ tenantId, phone });
  if (!windowOpen(contact)) throw new Error('24-hour window closed: send an approved template');
  return send(tenantId, phone, { type: 'text', text: { body: text } }, { type: 'text', text, source });
}

async function sendTemplate(tenantId, phone, name, language, params = []) {
  const contact = await Contact.findOne({ tenantId, phone });
  if (!contact?.optedIn || contact.optedOut) throw new Error('This contact has not opted in');
  const components = params.length ? [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text })) }] : [];
  return send(tenantId, phone, { type: 'template', template: { name, language: { code: language }, components } },
    { type: 'template', text: `[template: ${name}]`, source: 'agent' });
}

module.exports = { sendText, sendTemplate, windowOpen };
```

### src/services/llm.js

```javascript
// Sample uses Anthropic's API. Replace this one function to use another provider.
module.exports = async function llm(system, messages) {
  const res = await fetch('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'x-api-key': process.env.LLM_API_KEY, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
    body: JSON.stringify({ model: process.env.LLM_MODEL, max_tokens: 500, system, messages }),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(json.error?.message || 'LLM error');
  return json.content.map((b) => b.text || '').join('').trim();
};
```

### src/services/agent.js

```javascript
const { Tenant, Contact, Message } = require('../models');
const { sendText } = require('./messaging');
const llm = require('./llm');

const rules = (info) => `You are the customer support assistant of one business. Answer only about that business,
using only the facts below. For anything else, say you can only help with this business.
If you are unsure, or the customer asks for a person, reply with exactly HANDOFF.
Never ask for card numbers, bank details or government ID numbers.
Facts: ${info}`;

module.exports = async function reply(tenantId, phone, msg) {
  const contact = await Contact.findOne({ tenantId, phone });
  if (/^\s*(stop|unsubscribe)\s*$/i.test(msg.text?.body || '')) {
    await sendText(tenantId, phone, 'You are unsubscribed. We will not send you more messages.', 'ai');
    return Contact.updateOne({ _id: contact._id }, { optedOut: true, optedIn: false });
  }
  if (contact.handoff) return;

  let answer = 'HANDOFF';
  if (msg.type === 'text') {
    const tenant = await Tenant.findById(tenantId);
    const recent = await Message.find({ tenantId, phone, text: { $ne: null } }).sort({ at: -1 }).limit(12).lean();
    const history = recent.reverse().map((m) => ({ role: m.direction === 'in' ? 'user' : 'assistant', content: m.text }));
    while (history[0]?.role !== 'user') history.shift();
    answer = await llm(rules(tenant.businessInfo), history).catch((e) => { console.error(e.message); return 'HANDOFF'; });
  }
  if (answer.includes('HANDOFF')) {
    await Contact.updateOne({ _id: contact._id }, { handoff: true });
    answer = 'I am passing this chat to our team. A person will reply here.';
  }
  await sendText(tenantId, phone, answer, 'ai');
};
```

### src/routes/chats.js

```javascript
const router = require('express').Router();
const { Contact, Message } = require('../models');
const { sendText, sendTemplate } = require('../services/messaging');
const { route } = require('../middleware/auth');

router.get('/', route((req) => Contact.find({ tenantId: req.user.tenantId }).sort({ lastInboundAt: -1 }).limit(100)));
router.get('/:phone', route(async (req) => (await Message.find({ tenantId: req.user.tenantId, phone: req.params.phone })
  .sort({ at: -1 }).limit(100)).reverse()));
router.post('/:phone/reply', route(async (req) => {
  await sendText(req.user.tenantId, req.params.phone, String(req.body.text), 'agent');
  await Contact.updateOne({ tenantId: req.user.tenantId, phone: req.params.phone }, { handoff: true });
}));
router.patch('/:phone', route(async (req) => {
  const set = {};
  for (const key of ['handoff', 'optedIn']) if (typeof req.body[key] === 'boolean') set[key] = req.body[key];
  if (set.optedIn) set.optedOut = false;
  await Contact.updateOne({ tenantId: req.user.tenantId, phone: req.params.phone }, set, { upsert: true });
}));
router.post('/:phone/template', route(async (req) => {
  const { name, language = 'en_US', params } = req.body;
  await sendTemplate(req.user.tenantId, req.params.phone, name, language, params);
}));

module.exports = router;
```

### src/routes/templates.js

```javascript
const router = require('express').Router();
const { graph, tenantWithToken } = require('../services/graph');
const llm = require('../services/llm');
const { route } = require('../middleware/auth');

router.get('/', route(async (req) => {
  const { tenant, token } = await tenantWithToken(req.user.tenantId);
  return (await graph(`${tenant.wabaId}/message_templates?fields=name,status,category,language,components`, { token })).data;
}));

router.post('/draft', route(async (req) => {
  const out = await llm(`Write one WhatsApp message template. Reply with JSON only:
{"name":"lowercase_with_underscores","category":"UTILITY or MARKETING","body":"text using {{1}}","examples":["value for {{1}}"]}
Body under 1024 characters. Do not start or end the body with a variable.`, [{ role: 'user', content: String(req.body.goal) }]);
  return JSON.parse(out.slice(out.indexOf('{'), out.lastIndexOf('}') + 1));
}));

router.post('/', route(async (req) => {
  const { name, category, body, examples = [], language = 'en_US' } = req.body;
  if (!/^[a-z0-9_]{1,512}$/.test(name)) throw new Error('Name: lowercase letters, digits and underscores only');
  const { tenant, token } = await tenantWithToken(req.user.tenantId);
  return graph(`${tenant.wabaId}/message_templates`, { token, body: {
    name, category, language,
    components: [{ type: 'BODY', text: body, ...(examples.length && { example: { body_text: [examples] } }) }],
  } });
}));

module.exports = router;
```

## 5. React screens

Four screens cover sign-in, WhatsApp connection, the inbox and templates.

### vite.config.js

```javascript
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

const api = 'http://localhost:4000';
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    allowedHosts: [process.env.TUNNEL_HOST].filter(Boolean),   // your tunnel's host name
    proxy: { '/api': api, '/webhook': api, '/legal': api },
  },
});
```

### index.html

```html
<!doctype html>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>WhatsApp Agent</title>
<div id="root"></div>
<script type="module" src="/src/main.jsx"></script>
```

### src/api.js

```javascript
export async function api(url, body, method = body ? 'POST' : 'GET') {
  const res = await fetch('/api' + url, {
    method, headers: { 'Content-Type': 'application/json' }, body: body && JSON.stringify(body),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || 'Request failed');
  return json;
}
```

### src/main.jsx

```jsx
import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { api } from './api';
import Login from './pages/Login';
import Connect from './pages/Connect';
import Inbox from './pages/Inbox';
import Templates from './pages/Templates';

const pages = { Inbox, Templates, Connect };

function App() {
  const [tenant, setTenant] = useState();      // undefined = loading, null = signed out
  const [page, setPage] = useState('Inbox');
  const load = () => api('/auth/me').then(setTenant).catch(() => setTenant(null));
  useEffect(() => { load(); }, []);
  if (tenant === undefined) return <p>Loading…</p>;
  if (!tenant) return <Login onDone={load} />;
  const Page = pages[page];
  return (
    <main>
      <nav>
        {Object.keys(pages).map((name) => <button key={name} onClick={() => setPage(name)}>{name}</button>)}
        <button onClick={() => api('/auth/logout', {}).then(load)}>Sign out</button>
      </nav>
      <Page tenant={tenant} reload={load} />
    </main>
  );
}
createRoot(document.getElementById('root')).render(<App />);
```

### src/pages/Login.jsx

```jsx
import { useState } from 'react';
import { api } from '../api';

export default function Login({ onDone }) {
  const [form, setForm] = useState({ email: '', password: '', businessName: '' });
  const [error, setError] = useState('');
  const field = (name, type, label) => (
    <input type={type} placeholder={label} value={form[name]} onChange={(e) => setForm({ ...form, [name]: e.target.value })} />
  );
  const go = (path) => api('/auth/' + path, form).then(onDone).catch((e) => setError(e.message));
  return (
    <main>
      <h2>Sign in</h2>
      {field('email', 'email', 'Email')}
      {field('password', 'password', 'Password (10+ characters)')}
      {field('businessName', 'text', 'Business name (new accounts)')}
      <button onClick={() => go('login')}>Sign in</button>
      <button onClick={() => go('register')}>Create account</button>
      <p role="alert">{error}</p>
      <a href="/legal/privacy">Privacy</a> · <a href="/legal/terms">Terms</a> · <a href="/legal/data-deletion">Data deletion</a>
    </main>
  );
}
```

### src/pages/Connect.jsx

```jsx
import { useEffect, useRef, useState } from 'react';
import { api } from '../api';

const { VITE_APP_ID, VITE_CONFIG_ID } = import.meta.env;

export default function Connect({ tenant, reload }) {
  const signup = useRef({});                 // the code and account ID arrive separately
  const [ready, setReady] = useState(!!window.FB);
  const [status, setStatus] = useState('');
  const [info, setInfo] = useState(tenant.businessInfo || '');

  async function finish() {
    const { code, wabaId } = signup.current;
    if (!code || !wabaId) return;
    signup.current = {};
    try {
      await api('/onboarding', { code, wabaId });
      setStatus('Connected. Keep the WhatsApp Business app open while data syncs.');
      reload();
    } catch (e) { setStatus(e.message); }
  }

  useEffect(() => {
    const onMessage = (e) => {
      if (!/^https:\/\/([a-z]+\.)?facebook\.com$/.test(e.origin)) return;
      try {
        const msg = JSON.parse(e.data);
        if (msg.type === 'WA_EMBEDDED_SIGNUP' && msg.data?.is_on_biz_app) {
          signup.current.wabaId = msg.data.messaging_account_ids[0];
          finish();
        }
      } catch { /* other Facebook messages are not JSON */ }
    };
    window.addEventListener('message', onMessage);
    window.fbAsyncInit = () => { window.FB.init({ appId: VITE_APP_ID, xfbml: false, version: 'v27.0' }); setReady(true); };
    if (!document.getElementById('fb-sdk')) {
      const script = Object.assign(document.createElement('script'), { id: 'fb-sdk', async: true, src: 'https://connect.facebook.net/en_US/sdk.js' });
      document.body.appendChild(script);
    }
    return () => window.removeEventListener('message', onMessage);
  }, []);

  const launch = () => window.FB.login(
    (r) => { signup.current.code = r.authResponse?.code; finish(); },
    { config_id: VITE_CONFIG_ID, response_type: 'code', override_default_response_type: true, extras: { version: 'v5' } },
  );

  return (
    <section>
      <h2>WhatsApp connection: {tenant.status}</h2>
      {tenant.status === 'connected' && <p>History sync: {tenant.historyProgress}%</p>}
      <button disabled={!ready} onClick={launch}>Connect your WhatsApp Business app</button>
      <p role="status">{status}</p>
      <h3>What the agent may answer from</h3>
      <textarea rows="6" value={info} onChange={(e) => setInfo(e.target.value)} />
      <button onClick={() => api('/auth/me', { businessInfo: info }, 'PUT').then(() => { setStatus('Saved'); reload(); })}>Save</button>
    </section>
  );
}
```

### src/pages/Inbox.jsx

```jsx
import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';

export default function Inbox() {
  const [chats, setChats] = useState([]);
  const [phone, setPhone] = useState('');
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const chat = chats.find((c) => c.phone === phone);

  const load = useCallback(async () => {
    try {
      setChats(await api('/chats'));
      setMessages(phone ? await api(`/chats/${phone}`) : []);
    } catch (e) { setError(e.message); }
  }, [phone]);
  useEffect(() => { load(); const timer = setInterval(load, 3000); return () => clearInterval(timer); }, [load]);

  const run = (promise) => promise.then(() => { setError(''); load(); }).catch((e) => setError(e.message));

  return (
    <section>
      <h2>Inbox</h2>
      <select value={phone} onChange={(e) => setPhone(e.target.value)}>
        <option value="">Choose a chat</option>
        {chats.map((c) => <option key={c.phone} value={c.phone}>{c.name || c.phone}{c.handoff ? ' (person)' : ' (bot)'}</option>)}
      </select>
      {chat && (
        <>
          <button onClick={() => run(api(`/chats/${phone}`, { handoff: !chat.handoff }, 'PATCH'))}>
            {chat.handoff ? 'Hand back to bot' : 'Take over'}
          </button>
          <ul>{messages.map((m) => <li key={m._id}><b>{m.direction === 'in' ? 'Customer' : m.source}:</b> {m.text} <small>{m.status}</small></li>)}</ul>
          <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Reply as a person" />
          <button onClick={() => run(api(`/chats/${phone}/reply`, { text }).then(() => setText('')))}>Send</button>
        </>
      )}
      <p role="alert">{error}</p>
    </section>
  );
}
```

### src/pages/Templates.jsx

```jsx
import { useState } from 'react';
import { api } from '../api';

const empty = { name: '', category: 'UTILITY', body: '', examples: '' };
const split = (v) => (v ? v.split('|').map((s) => s.trim()) : []);

export default function Templates() {
  const [goal, setGoal] = useState('');
  const [form, setForm] = useState(empty);
  const [list, setList] = useState([]);
  const [send, setSend] = useState({ phone: '', params: '', optedIn: false });
  const [msg, setMsg] = useState('');
  const run = (promise) => promise.then(() => setMsg('Done')).catch((e) => setMsg(e.message));
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  const refresh = () => api('/templates').then(setList);
  const draft = () => api('/templates/draft', { goal }).then((t) => setForm({ ...t, examples: (t.examples || []).join(' | ') }));
  const create = () => api('/templates', { ...form, examples: split(form.examples) }).then(refresh);
  const sendNow = async () => {
    if (send.optedIn) await api(`/chats/${send.phone}`, { optedIn: true }, 'PATCH');
    await api(`/chats/${send.phone}/template`, { name: form.name, params: split(send.params) });
  };

  return (
    <section>
      <h2>Message templates</h2>
      <input value={goal} onChange={(e) => setGoal(e.target.value)} placeholder="Describe the template" />
      <button onClick={() => run(draft())}>Draft with AI</button>
      <input value={form.name} onChange={set('name')} placeholder="template_name" />
      <select value={form.category} onChange={set('category')}><option>UTILITY</option><option>MARKETING</option></select>
      <textarea rows="4" value={form.body} onChange={set('body')} placeholder="Hi {{1}}, your order is ready." />
      <input value={form.examples} onChange={set('examples')} placeholder="Example values, separated by |" />
      <button onClick={() => run(create())}>Submit to WhatsApp</button>
      <button onClick={() => run(refresh())}>Refresh status</button>
      <ul>{list.map((t) => <li key={t.name + t.language}>{t.name}: {t.status} ({t.category})</li>)}</ul>
      <h3>Send the template named above</h3>
      <input value={send.phone} onChange={(e) => setSend({ ...send, phone: e.target.value })} placeholder="Number with country code, digits only" />
      <input value={send.params} onChange={(e) => setSend({ ...send, params: e.target.value })} placeholder="Values, separated by |" />
      <label><input type="checkbox" checked={send.optedIn} onChange={(e) => setSend({ ...send, optedIn: e.target.checked })} /> This person agreed to receive messages</label>
      <button onClick={() => run(sendNow())}>Send</button>
      <p role="status">{msg}</p>
    </section>
  );
}
```

## 6. Testing and what is still to add

The React app builds, and the server logic passed tests with MongoDB, Meta and the AI provider simulated. Run it against a real database and your Meta app before relying on it.

### Test before App Review

Signup through your own screen needs onboarding access, so first test with Meta's test number. Add that number's account to your signed-in tenant directly: set `wabaId`, `phoneNumberId`, `status: 'connected'` and `tokenEnc` (your system user token passed through `encrypt`).

- [ ] Webhook verifies in the Meta dashboard
- [ ] Message from your phone appears in the inbox and gets a reply
- [ ] Asking for a person stops the bot
- [ ] STOP unsubscribes
- [ ] AI draft submits and shows a status
- [ ] Approved template reaches an opted-in test number

### Add before real clients

- [ ] Policy pages in `server/legal/`
- [ ] A way to delete a client's account and data, matching your data deletion page
- [ ] Password reset and email verification
- [ ] Retry for failed webhook events, and automatic cleanup of old ones
- [ ] Several workers, so one slow AI reply does not delay other clients
- [ ] Retry for a sync that fails during signup, within 24 hours
- [ ] Media download and display (images, audio, documents)
- [ ] Customers who use a username and hide their phone number (currently skipped)
- [ ] Live inbox updates with Socket.IO instead of 3-second polling
- [ ] Pagination, styling, logs, monitoring and database backups
- [ ] A permanent HTTPS server
