const express = require('express');
const crypto = require('node:crypto');
const { QueryTypes, Transaction } = require('sequelize');
const { rateLimit } = require('express-rate-limit');
const { sequelize, User, PasswordHistory, PasswordReset } = require('../models');
const { policy } = require('../config/passwordPolicy');
const validate = require('../middleware/validate');
const { requestResetSchema, verifyResetSchema, completeResetSchema } = require('../validation/passwordResetSchemas');
const { generateResetCode, digestToken, matchesToken } = require('../utils/resetTokens');
const { generateSalt, hashPassword, verifyPassword } = require('../utils/crypto');
const { mailConfigured, sendResetCode } = require('../utils/resetMailer');

const router = express.Router();
const TEN_MINUTES = 10 * 60 * 1000;
const MAX_CODE_ATTEMPTS = 5;
const SENT_MESSAGE = 'If an account exists with this email, a reset code has been sent. Check your inbox and spam folder.';
const INVALID_CODE = 'Invalid or expired code. Request a new code if needed.';
const INVALID_GRANT = 'Reset authorization is invalid or expired. Start again.';
const toSqlDate = (date) => date.toISOString().replace('T', ' ').replace('Z', ' +00:00');

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 60,
  standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many recovery attempts. Please try again later.' },
});
const requestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, limit: 10,
  standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many reset requests. Please try again later.' },
});

// Values are bound separately from fixed SQL text (including email lookup).
async function findUser(email, transaction) {
  const rows = await sequelize.query('SELECT id, password_hash FROM users WHERE email = $email LIMIT 1', {
    bind: { email }, type: QueryTypes.SELECT, transaction,
  });
  return rows[0];
}

router.use(['/forgot-password', '/verify-reset-code', '/reset-password'], resetLimiter, (req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post('/forgot-password', requestLimiter, validate(requestResetSchema), async (req, res) => {
  // Same response for all addresses when SMTP has not been configured.
  if (!mailConfigured()) return res.status(503).json({ error: 'Password recovery email is not configured. Contact the administrator.' });
  const { email } = req.validatedBody;
  const code = generateResetCode();
  const codeHash = digestToken(code);
  const now = new Date();

  // SQLite IMMEDIATE transactions serialize competing requests. A new request
  // replaces both an older email code and any authorization issued for it.
  const userId = await sequelize.transaction({ type: Transaction.TYPES.IMMEDIATE }, async (transaction) => {
    const user = await findUser(email, transaction);
    if (!user) return null;
    const previous = await PasswordReset.findByPk(user.id, { transaction });
    if (previous && now - previous.updatedAt < 60000) return null;
    await PasswordReset.upsert({
      userId: user.id, codeHash, credentialHash: digestToken(user.password_hash),
      expiresAt: new Date(now.getTime() + TEN_MINUTES),
      attempts: 0, grantHash: null, grantExpiresAt: null,
      createdAt: now, updatedAt: now,
    }, { transaction });
    return user.id;
  });

  if (userId) {
    try {
      await sendResetCode(email, code);
    } catch {
      // Do not log SMTP errors: they may contain message text or credentials.
      // Conditional deletion never removes a newer request's code.
      await PasswordReset.destroy({ where: { userId, codeHash } });
      console.error('Password reset email delivery failed. Check SMTP configuration.');
      // Keep the public response identical to an unknown email address.
    }
  }
  return res.json({ message: SENT_MESSAGE });
});

router.post('/verify-reset-code', validate(verifyResetSchema), async (req, res) => {
  const { email, code } = req.validatedBody;
  const user = await findUser(email);
  if (!user) return res.status(400).json({ error: INVALID_CODE });
  const now = new Date();

  // Reserve a guess atomically BEFORE comparison, so parallel guesses cannot
  // bypass the limit. An expired, consumed or exhausted code matches no row.
  const rows = await sequelize.query(
    `UPDATE password_resets SET attempts = attempts + 1
     WHERE user_id = $id AND code_hash IS NOT NULL
       AND expires_at > $now AND attempts < $max AND credential_hash = $credential
     RETURNING code_hash`,
    { bind: { id: user.id, now: toSqlDate(now), max: MAX_CODE_ATTEMPTS, credential: digestToken(user.password_hash) }, type: QueryTypes.SELECT },
  );
  if (!rows.length || !matchesToken(code, rows[0].code_hash)) {
    return res.status(400).json({ error: INVALID_CODE });
  }

  const resetToken = crypto.randomBytes(32).toString('hex');
  // One-time exchange: simultaneous submissions of the same code produce only
  // one authorization. The client never chooses which account it authorizes.
  const granted = await sequelize.query(
    `UPDATE password_resets SET code_hash = NULL, grant_hash = $grant,
       grant_expires_at = $expires
     WHERE user_id = $id AND code_hash = $code AND expires_at > $now
     RETURNING user_id`,
    { bind: {
      id: user.id, code: rows[0].code_hash, grant: digestToken(resetToken),
      now: toSqlDate(new Date()), expires: toSqlDate(new Date(Date.now() + TEN_MINUTES)),
    }, type: QueryTypes.SELECT },
  );
  if (!granted.length) return res.status(400).json({ error: INVALID_CODE });
  return res.json({ message: 'Code verified. You may reset your password.', resetToken });
});

// Recovery-only reset. The normal "change password using the old password"
// screen (Part A section 2) is a separate teammate's responsibility.
router.post('/reset-password', validate(completeResetSchema), async (req, res) => {
  const { resetToken, password } = req.validatedBody;
  const result = await sequelize.transaction({ type: Transaction.TYPES.IMMEDIATE }, async (transaction) => {
    const rows = await sequelize.query(
      `SELECT user_id, credential_hash FROM password_resets
       WHERE grant_hash = $grant AND grant_expires_at > $now LIMIT 1`,
      { bind: { grant: digestToken(resetToken), now: toSqlDate(new Date()) }, type: QueryTypes.SELECT, transaction },
    );
    if (!rows.length) return { error: INVALID_GRANT };
    const user = await User.scope('withCredentials').findByPk(rows[0].user_id, { transaction });
    if (!user || digestToken(user.passwordHash) !== rows[0].credential_hash) return { error: INVALID_GRANT };
    if (password.toLowerCase().includes(user.username)) {
      return { error: 'Password must not contain your username' };
    }

    const recent = await PasswordHistory.findAll({
      where: { userId: user.id }, order: [['createdAt', 'DESC'], ['id', 'DESC']],
      limit: policy.historyCount, transaction,
    });
    // Match section 2: the current password plus the last historyCount rows.
    const previous = recent;
    if (verifyPassword(password, user.salt, user.passwordHash)
        || previous.some((entry) => verifyPassword(password, entry.salt, entry.passwordHash))) {
      return { error: 'This password was used recently. Please choose a password you have not used before.' };
    }

    const salt = generateSalt();
    const passwordHash = hashPassword(password, salt);
    await user.update({ salt, passwordHash, failedLoginAttempts: 0, lockedUntil: null }, { transaction });
    await PasswordHistory.create({ userId: user.id, salt, passwordHash }, { transaction });
    // Password write, history write and authorization consumption commit together.
    await PasswordReset.destroy({ where: { userId: user.id }, transaction });
    return { message: 'Password reset successful. Log in with your new password.' };
  });
  return res.status(result.error ? 400 : 200).json(result);
});

module.exports = router;
