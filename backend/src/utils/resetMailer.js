const nodemailer = require('nodemailer');
const env = require('../config/env');

function mailConfigured() {
  return Boolean(env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS && env.SMTP_FROM);
}

let transport;
async function sendResetCode(email, code) {
  transport ??= nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure: env.SMTP_SECURE,
    requireTLS: true,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
    connectionTimeout: 5000,
    greetingTimeout: 5000,
    socketTimeout: 10000,
  });
  const result = await transport.sendMail({
    from: { name: 'Communication_LTD', address: env.SMTP_FROM },
    to: { address: email },
    subject: 'Communication_LTD password reset code',
    text: `Your password reset code is:\n\n${code}\n\nEnter this 6-digit code in the reset screen.\nThe code expires in 10 minutes and can be used once.\nIf you did not request this, you can ignore this email.`,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  if (!result.accepted?.length) throw new Error('Reset email was not accepted');
}

module.exports = { mailConfigured, sendResetCode };
