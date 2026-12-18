import { z } from 'zod'

export const CUSTOMER_NAME_PATTERN = /^[a-zA-Z\u0590-\u05FF0-9 .'-]{2,100}$/
export const PHONE_PATTERN = /^(?=(?:.*\d){7,})[0-9+\- ()]{7,20}$/

export const ALLOWED_PACKAGES = [
  'Basic 100Mb',
  'Home 500Mb',
  'Fiber 1000Mb',
  'Business Dedicated 5Gb',
]

export const ALLOWED_SECTORS = [
  'Private',
  'SMB',
  'Enterprise',
  'Public & Education',
]

export const customerSchema = z.object({
  fullName: z
    .string()
    .trim()
    .regex(CUSTOMER_NAME_PATTERN, 'Customer name must be 2-100 characters (letters, digits, spaces, hyphen or dot)'),
  email: z
    .string()
    .trim()
    .toLowerCase()
    .max(254, 'Email is too long')
    .pipe(z.email('Invalid email address')),
  phone: z
    .string()
    .trim()
    .regex(PHONE_PATTERN, 'Phone number must be 7-20 digits and valid symbols (+, -, spaces)'),
  internetPackage: z.enum(ALLOWED_PACKAGES, {
    error: 'Please select a valid internet package',
  }),
  sector: z.enum(ALLOWED_SECTORS, {
    error: 'Please select a valid sector',
  }),
})