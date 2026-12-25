const { z } = require('zod');

// Allowlist: English & Hebrew letters, digits, spaces, hyphen, apostrophe and dot.
// Rejects HTML/SQL injection characters (<, >, ;, ", --) outright at validation.
const CUSTOMER_NAME_PATTERN = /^[a-zA-Z\u0590-\u05FF0-9 .'-]{2,100}$/;
const PHONE_PATTERN = /^(?=(?:.*\d){7,})[0-9+\- ()]{7,20}$/;

const ALLOWED_PACKAGES = [
  'Basic 100Mb',
  'Home 500Mb',
  'Fiber 1000Mb',
  'Business Dedicated 5Gb',
];

const ALLOWED_SECTORS = [
  'Private',
  'SMB',
  'Enterprise',
  'Public & Education',
];

// Only real strings are accepted; objects, arrays and numbers fail here.
function requiredString(label) {
  return z.string({
    error: (issue) => (issue.input === undefined ? `${label} is required` : `${label} must be a text value`),
  });
}

// strictObject: unknown keys are rejected (blocks mass-assignment).
// Every field must be a string (blocks operator/type-confusion payloads such as {"$gt": ""}).
const createCustomerSchema = z.strictObject({
  fullName: requiredString('Customer name')
    .trim()
    .regex(CUSTOMER_NAME_PATTERN, 'Customer name must be 2-100 characters (letters, digits, spaces, hyphen or dot)'),
  email: requiredString('Email')
    .trim()
    .toLowerCase()
    .max(254, 'Email is too long')
    .pipe(z.email('Invalid email address')),
  phone: requiredString('Phone number')
    .trim()
    .regex(PHONE_PATTERN, 'Phone number must be 7-20 digits and valid symbols (+, -, spaces)'),
  internetPackage: z.enum(ALLOWED_PACKAGES, {
    error: 'Please select a valid internet package',
  }),
  sector: z.enum(ALLOWED_SECTORS, {
    error: 'Please select a valid sector',
  }),
});

module.exports = {
  createCustomerSchema,
  ALLOWED_PACKAGES,
  ALLOWED_SECTORS,
  CUSTOMER_NAME_PATTERN,
};