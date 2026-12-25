import axios from 'axios'

// Public, non-secret value (see frontend/.env.example).
const API_URL = import.meta.env.VITE_API_URL ?? 'http://127.0.0.1:4000'

const api = axios.create({
  baseURL: API_URL,
  timeout: 10_000,
  headers: { 'Content-Type': 'application/json' },
  withCredentials: false, // no cookies are needed for registration
})

export async function getPasswordPolicy({ signal } = {}) {
  const { data } = await api.get('/api/auth/password-policy', { signal })
  return data
}

// Sends only the three fields the API expects (confirmPassword stays in the browser).
// The password goes to the server as typed; hashing happens server-side only.
export async function registerUser({ username, email, password }) {
  const { data } = await api.post('/api/auth/register', { username, email, password })
  return data
}

// Sends only the three fields the API expects (confirmPassword stays in the browser).
export async function changePassword({ username, currentPassword, newPassword }) {
  const { data } = await api.post('/api/auth/change-password', { username, currentPassword, newPassword })
  return data
}

/**
- Turns an axios error into a message for the user. Server internals are never
- shown: unexpected statuses get a generic message.
 */
export function parseApiError(error) {
  if (!error.response) {
    return {
      message: 'Cannot reach the server. Please check that the API is running and try again.',
      fieldErrors: {},
    }
  }

  const { status, data } = error.response
  switch (status) {
    case 400:
      return {
        message: data?.formErrors?.[0] ?? 'Please fix the highlighted fields.',
        fieldErrors: data?.fieldErrors ?? {},
      }
    // The server does not say which of the two was wrong, and neither do we.
    case 401:
      return { message: 'Incorrect username or current password.', fieldErrors: {} }
    case 409:
      return { message: 'This username or email is already in use.', fieldErrors: {} }
    // Account lockout: the server's message says how long the lock lasts. It is plain
    // text and rendered escaped by React.
    case 423:
      return {
        message:
          typeof data?.error === 'string' ? data.error : 'This account is temporarily locked. Please try again later.',
        fieldErrors: {},
      }
    case 429:
      return { message: 'Too many attempts. Please wait a few minutes and try again.', fieldErrors: {} }
    default:
      return { message: 'Something went wrong on our side. Please try again later.', fieldErrors: {} }
  }
}

// Sends only the two fields the API expects. The password goes to the server as
// typed; it is compared against the stored HMAC hash server-side only.
export async function loginUser({ username, password }) {
  const { data } = await api.post('/api/auth/login', { username, password })
  return data
}

export async function requestPasswordReset(email) {
  const { data } = await api.post('/api/auth/forgot-password', { email }, { timeout: 30_000 })
  return data
}

export async function verifyResetCode(email, code) {
  const { data } = await api.post('/api/auth/verify-reset-code', { email, code })
  return data
}

export async function resetPassword({ resetToken, password, confirmPassword }) {
  const { data } = await api.post('/api/auth/reset-password', { resetToken, password, confirmPassword })
  return data
}

export function parseResetError(error) {
  const status = error.response?.status
  const data = error.response?.data
  if ((status === 400 || status === 503) && typeof data?.error === 'string') {
    return { message: data.error, fieldErrors: data.fieldErrors ?? {} }
  }
  return parseApiError(error)
}

/**
- Login-specific error messages. 401 deliberately does not say whether the
- username or the password was wrong; 423 shows the server's lockout message
- (plain text, rendered escaped by React). Everything else uses parseApiError.
 */
export function parseLoginError(error) {
  const status = error.response?.status
  if (status === 401) {
    return { message: 'Incorrect username or password.', fieldErrors: {} }
  }
  if (status === 423) {
    const serverMessage = error.response.data?.error
    return {
      message: typeof serverMessage === 'string' ? serverMessage : 'This account is temporarily locked. Please try again later.',
      fieldErrors: {},
    }
  }
  return parseApiError(error)
}

// Sends new customer details to the backend API.
export async function createCustomer(customerData) {
  const { data } = await api.post('/api/customers', customerData)
  return data
}

// Fetches all existing customers from the backend API.
export async function getCustomers({ signal } = {}) {
  const { data } = await api.get('/api/customers', { signal })
  return data
}