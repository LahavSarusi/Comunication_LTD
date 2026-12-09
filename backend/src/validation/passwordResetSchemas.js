const { z } = require('zod');
const { policy } = require('../config/passwordPolicy');
const { buildPasswordSchema } = require('./userSchemas');

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Invalid email address'));
const requestResetSchema = z.strictObject({ email });
const verifyResetSchema = z.strictObject({
  email,
  code: z.string().trim().regex(/^[0-9]{6}$/, 'Enter the 6-digit email code'),
});
const completeResetSchema = z.strictObject({
  resetToken: z.string().regex(/^[0-9a-f]{64}$/),
  password: buildPasswordSchema(policy),
  confirmPassword: z.string(),
}).refine((data) => data.password === data.confirmPassword, {
  path: ['confirmPassword'], message: 'Passwords do not match',
});

module.exports = { requestResetSchema, verifyResetSchema, completeResetSchema };
