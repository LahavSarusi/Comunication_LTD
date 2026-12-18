const { test, before, after, beforeEach } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');

const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'communication-reset-'));
Object.assign(process.env, {
  NODE_ENV: 'test', DB_STORAGE: path.join(directory, 'test.sqlite'),
  HMAC_SECRET: crypto.randomBytes(32).toString('hex'), CORS_ORIGIN: 'http://localhost:5173',
  SMTP_HOST: 'smtp.example.test', SMTP_PORT: '587', SMTP_SECURE: 'false',
  SMTP_USER: 'test', SMTP_PASS: 'test', SMTP_FROM: 'sender@example.com',
});

// Local transport double: exercise the real mail-building code without sending
// an email, requiring credentials or relying on an external SMTP service.
const nodemailer = require('nodemailer');
let messages = [];
let failMail = false;
nodemailer.createTransport = (options) => {
  assert.equal(options.requireTLS, true);
  return { async sendMail(message) {
    if (failMail) throw new Error('Simulated SMTP failure');
    messages.push(message);
    return { accepted: [message.to.address] };
  } };
};

const { sequelize, User, PasswordHistory, PasswordReset } = require('../src/models');
const { generateSalt, hashPassword, verifyPassword } = require('../src/utils/crypto');
const { generateResetCode, digestToken } = require('../src/utils/resetTokens');
const app = require('../src/app');
const EMAIL = 'adi@example.com';
const ORIGINAL = 'Gr8t!Horizon#77';
const NEW_PASSWORD = 'N3w!Orchid#88';
let user;
let server;
let base;

before(async () => {
  await sequelize.sync();
  server = await new Promise((resolve) => {
    const listener = app.listen(0, '127.0.0.1', () => resolve(listener));
  });
  base = `http://127.0.0.1:${server.address().port}/api/auth`;
});
after(async () => {
  if (server) await new Promise((resolve) => server.close(resolve));
  await sequelize.close();
  fs.rmSync(directory, { recursive: true, force: true });
});
beforeEach(async () => {
  messages = [];
  failMail = false;
  await User.destroy({ where: {} });
  const salt = generateSalt();
  const passwordHash = hashPassword(ORIGINAL, salt);
  user = await User.create({ username: 'adi_test', email: EMAIL, salt, passwordHash });
  await PasswordHistory.create({ userId: user.id, salt, passwordHash });
});

async function post(route, data) {
  const response = await fetch(base + route, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  });
  return { status: response.status, body: await response.json(), headers: response.headers };
}
const request = (email = EMAIL) => post('/forgot-password', { email });
const verify = (code, email = EMAIL) => post('/verify-reset-code', { email, code });
const complete = (resetToken, password = NEW_PASSWORD) => post('/reset-password', { resetToken, password, confirmPassword: password });
async function seedCode(options = {}, code = generateResetCode()) {
  await PasswordReset.upsert({
    userId: user.id, codeHash: digestToken(code), credentialHash: digestToken(user.passwordHash),
    expiresAt: new Date(Date.now() + 600000), attempts: 0, grantHash: null, grantExpiresAt: null,
    ...options,
  });
  return code;
}

test('full flow: SHA-1 email code -> verify -> reset -> old login fails, new login works', async () => {
  const sent = await request(' ADI@example.com ');
  assert.equal(sent.status, 200);
  assert.equal(sent.headers.get('cache-control'), 'no-store');
  assert.equal(messages.length, 1);
  assert.equal(messages[0].to.address, EMAIL);
  const code = messages[0].text.match(/\b[0-9]{6}\b/)[0];
  assert.ok(!JSON.stringify(sent.body).includes(code));
  const stored = await PasswordReset.findByPk(user.id);
  assert.equal(stored.codeHash, digestToken(code));
  assert.notEqual(stored.codeHash, code);
  const grant = await verify(code);
  assert.equal(grant.status, 200);
  assert.match(grant.body.resetToken, /^[0-9a-f]{64}$/);
  assert.equal((await complete(grant.body.resetToken)).status, 200);
  assert.equal(await PasswordReset.count(), 0);
  assert.equal(await PasswordHistory.count(), 2);
  assert.equal((await post('/login', { username: 'adi_test', password: ORIGINAL })).status, 401);
  assert.equal((await post('/login', { username: 'adi_test', password: NEW_PASSWORD })).status, 200);
  assert.equal((await verify(code)).status, 400);
  assert.equal((await complete(grant.body.resetToken)).status, 400);
});

test('unknown and registered email receive identical public responses', async () => {
  const known = await request();
  const unknown = await request('absent@example.com');
  assert.deepEqual(known.body, unknown.body);
  assert.equal(unknown.status, 200);
  assert.equal(messages.length, 1);
});

test('a six-digit code preserves a leading zero through verification and reset', async () => {
  await seedCode({}, '012345');
  assert.equal((await verify('12345')).status, 400);
  const grant = await verify('012345');
  assert.equal(grant.status, 200);
  assert.equal((await complete(grant.body.resetToken)).status, 200);
});

test('invalid code, expired code, and a different email cannot authorize a reset', async () => {
  const code = await seedCode();
  assert.equal((await verify(code === '999999' ? '999998' : '999999')).status, 400);
  assert.equal((await verify(code, 'other@example.com')).status, 400);
  await PasswordReset.update({ expiresAt: new Date(Date.now() - 1000) }, { where: { userId: user.id } });
  assert.equal((await verify(code)).status, 400);
  assert.equal((await complete(crypto.randomBytes(32).toString('hex'))).status, 400);
  const saved = await User.scope('withCredentials').findByPk(user.id);
  assert.ok(verifyPassword(ORIGINAL, saved.salt, saved.passwordHash));
});

test('five wrong guesses exhaust a code, including parallel guesses', async () => {
  const code = await seedCode();
  const wrongCode = code === '000000' ? '000001' : '000000';
  const attempts = await Promise.all(Array.from({ length: 8 }, () => verify(wrongCode)));
  assert.ok(attempts.every((response) => response.status === 400));
  assert.equal((await PasswordReset.findByPk(user.id)).attempts, 5);
  assert.equal((await verify(code)).status, 400);
});

test('only one parallel exchange of a correct code succeeds', async () => {
  const code = await seedCode();
  const attempts = await Promise.all([verify(code), verify(code)]);
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
});

test('only one parallel password reset can consume an authorization', async () => {
  const grant = (await verify(await seedCode())).body.resetToken;
  const attempts = await Promise.all([complete(grant), complete(grant)]);
  assert.deepEqual(attempts.map((r) => r.status).sort(), [200, 400]);
  assert.equal(await PasswordHistory.count(), 2);
});

test('password policy, username, confirmation and current/history reuse are enforced', async () => {
  const grant = (await verify(await seedCode())).body.resetToken;
  for (const password of ['weak', 'Password!9#77', 'adi_test!9#88', ORIGINAL]) {
    assert.equal((await complete(grant, password)).status, 400);
  }
  assert.equal((await post('/reset-password', { resetToken: grant, password: NEW_PASSWORD, confirmPassword: 'different' })).status, 400);
  const oldSalt = generateSalt();
  await PasswordHistory.create({ userId: user.id, salt: oldSalt, passwordHash: hashPassword(NEW_PASSWORD, oldSalt) });
  assert.equal((await complete(grant)).status, 400);
  assert.equal((await complete(grant, 'Fr3sh!Violet#99')).status, 200);
});

test('expired authorization cannot change a password', async () => {
  const grant = (await verify(await seedCode())).body.resetToken;
  await PasswordReset.update({ grantExpiresAt: new Date(Date.now() - 1000) }, { where: { userId: user.id } });
  assert.equal((await complete(grant)).status, 400);
});

test('resend cooldown preserves the existing code and does not send another email', async () => {
  assert.equal((await request()).status, 200);
  const first = (await PasswordReset.findByPk(user.id)).codeHash;
  assert.equal((await request()).status, 200);
  assert.equal(messages.length, 1);
  assert.equal((await PasswordReset.findByPk(user.id)).codeHash, first);
});

test('a fresh email request revokes a previously verified authorization', async () => {
  const grant = (await verify(await seedCode())).body.resetToken;
  // Advance only the resend cooldown, without waiting in real time.
  await sequelize.query("UPDATE password_resets SET updated_at = datetime('now', '-61 seconds') WHERE user_id = $id", {
    bind: { id: user.id },
  });
  assert.equal((await request()).status, 200);
  assert.equal((await complete(grant)).status, 400);
});

test('changing the password through PR #1 invalidates older recovery codes and grants', async () => {
  const code = await seedCode();
  const grant = (await verify(code)).body.resetToken;
  const changed = await post('/change-password', {
    username: 'adi_test', currentPassword: ORIGINAL, newPassword: 'Ch4nged!Lilac#88',
  });
  assert.equal(changed.status, 200);
  assert.equal((await complete(grant)).status, 400);
  assert.equal((await verify(code)).status, 400);
});

test('successful recovery clears the existing login lockout', async () => {
  await user.update({ failedLoginAttempts: 3, lockedUntil: new Date(Date.now() + 600000) });
  const grant = (await verify(await seedCode())).body.resetToken;
  assert.equal((await complete(grant)).status, 200);
  assert.equal((await post('/login', { username: 'adi_test', password: NEW_PASSWORD })).status, 200);
});

test('objects, extra fields and SQL/XSS-like input are rejected without changing the password', async () => {
  assert.equal((await post('/forgot-password', { email: { $gt: '' } })).status, 400);
  assert.equal((await post('/verify-reset-code', { email: EMAIL, code: "' OR 1=1--" })).status, 400);
  assert.equal((await post('/verify-reset-code', { email: EMAIL, code: '<script>alert(1)</script>' })).status, 400);
  assert.equal((await post('/reset-password', { resetToken: 'a'.repeat(64), password: NEW_PASSWORD, confirmPassword: NEW_PASSWORD, userId: user.id })).status, 400);
});

test('SMTP failure deletes the unusable code and exposes no SMTP details', async () => {
  failMail = true;
  const result = await request();
  assert.equal(result.status, 200);
  assert.equal(await PasswordReset.count(), 0);
  assert.ok(!JSON.stringify(result.body).includes('SMTP'));
});

test('request rate limiter returns 429 after its budget is exhausted', async () => {
  let result;
  for (let i = 0; i < 11; i++) {
    result = await request('nobody@example.com');
    if (result.status === 429) break;
  }
  assert.equal(result.status, 429);
  assert.ok(result.headers.get('retry-after'));
});
