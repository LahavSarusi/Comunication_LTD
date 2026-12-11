import { useEffect, useState } from 'react'
import { z } from 'zod'
import { createCustomer, getCustomers, parseApiError } from '../../api/client.js'
import {
  ALLOWED_PACKAGES,
  ALLOWED_SECTORS,
  customerSchema,
} from '../../validation/customerSchema.js'
import './SystemScreen.css'

const EMPTY_FORM = {
  fullName: '',
  email: '',
  phone: '',
  internetPackage: ALLOWED_PACKAGES[2], // 'Fiber 1000Mb'
  sector: ALLOWED_SECTORS[0], // 'Private'
}

// All user/server text is rendered as plain JSX text, which React escapes.
// dangerouslySetInnerHTML is intentionally never used (XSS prevention).
function FieldErrors({ id, errors }) {
  if (!errors?.length) return null
  return (
    <ul id={id} className="field-errors">
      {errors.map((message) => (
        <li key={message}>{message}</li>
      ))}
    </ul>
  )
}

function SystemScreen({ currentUser, onLogout }) {
  const [form, setForm] = useState(EMPTY_FORM)
  const [fieldErrors, setFieldErrors] = useState({})
  const [serverError, setServerError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [lastAddedCustomer, setLastAddedCustomer] = useState(null)
  const [customers, setCustomers] = useState([])

  useEffect(() => {
    const controller = new AbortController()
    getCustomers({ signal: controller.signal })
      .then((data) => setCustomers(data.customers ?? []))
      .catch((error) => {
        if (!controller.signal.aborted) {
          setServerError(parseApiError(error).message)
        }
      })
    return () => controller.abort()
  }, [])

  function handleChange(event) {
    const { name, value } = event.target
    setForm((previous) => ({ ...previous, [name]: value }))
    setFieldErrors((previous) => ({ ...previous, [name]: undefined }))
    setServerError('')
  }

  async function handleSubmit(event) {
    event.preventDefault()
    if (submitting) return

    const result = customerSchema.safeParse(form)
    if (!result.success) {
      setFieldErrors(z.flattenError(result.error).fieldErrors)
      return
    }

    setSubmitting(true)
    setServerError('')
    try {
      const data = await createCustomer(result.data)
      setFieldErrors({})
      setLastAddedCustomer(data.customer)
      setCustomers((previous) => [data.customer, ...previous])
      setForm(EMPTY_FORM)
    } catch (error) {
      const { message, fieldErrors: serverFieldErrors } = parseApiError(error)
      setServerError(message)
      setFieldErrors(serverFieldErrors)
    } finally {
      setSubmitting(false)
    }
  }

  const errorProps = (name) => ({
    'aria-invalid': fieldErrors[name]?.length ? true : undefined,
    'aria-describedby': fieldErrors[name]?.length ? `customer-${name}-errors` : undefined,
  })

  return (
    <section className="system-dashboard">
      <header className="system-header">
        <div>
          <h1 className="register-title">Customer Management System</h1>
          <p className="register-subtitle">Communication_LTD subscriber &amp; package portal</p>
        </div>

        <div className="system-user-bar">
          {currentUser?.username && <span className="user-badge">Operator: {currentUser.username}</span>}
          {onLogout && (
            <button type="button" className="btn-link" onClick={onLogout}>
              Log out
            </button>
          )}
        </div>
      </header>

      {/* Requirement 4b: Display the newly entered customer's name on screen (React auto-escapes JSX text) */}
      {lastAddedCustomer && (
        <div className="alert alert-success" role="status" aria-live="polite">
          <span>
            New customer added: <strong>{lastAddedCustomer.fullName}</strong> ({lastAddedCustomer.internetPackage} —{' '}
            {lastAddedCustomer.sector})
          </span>
        </div>
      )}

      {serverError && (
        <div className="alert alert-error" role="alert">
          {serverError}
        </div>
      )}

      <div className="system-grid">
        <div className="system-panel">
          <h2 className="panel-title">Add New Customer</h2>
          <form className="register-form" onSubmit={handleSubmit} noValidate>
            <div className="field">
              <label htmlFor="customer-fullName">Customer Name</label>
              <input
                id="customer-fullName"
                name="fullName"
                type="text"
                value={form.fullName}
                onChange={handleChange}
                maxLength={100}
                required
                {...errorProps('fullName')}
              />
              <FieldErrors id="customer-fullName-errors" errors={fieldErrors.fullName} />
            </div>

            <div className="field">
              <label htmlFor="customer-email">Email</label>
              <input
                id="customer-email"
                name="email"
                type="email"
                value={form.email}
                onChange={handleChange}
                spellCheck={false}
                maxLength={254}
                required
                {...errorProps('email')}
              />
              <FieldErrors id="customer-email-errors" errors={fieldErrors.email} />
            </div>

            <div className="field">
              <label htmlFor="customer-phone">Phone</label>
              <input
                id="customer-phone"
                name="phone"
                type="tel"
                value={form.phone}
                onChange={handleChange}
                maxLength={20}
                required
                {...errorProps('phone')}
              />
              <FieldErrors id="customer-phone-errors" errors={fieldErrors.phone} />
            </div>

            <div className="field">
              <label htmlFor="customer-internetPackage">Internet Package</label>
              <select
                id="customer-internetPackage"
                name="internetPackage"
                value={form.internetPackage}
                onChange={handleChange}
                {...errorProps('internetPackage')}
              >
                {ALLOWED_PACKAGES.map((pkg) => (
                  <option key={pkg} value={pkg}>
                    {pkg}
                  </option>
                ))}
              </select>
              <FieldErrors id="customer-internetPackage-errors" errors={fieldErrors.internetPackage} />
            </div>

            <div className="field">
              <label htmlFor="customer-sector">Sector</label>
              <select
                id="customer-sector"
                name="sector"
                value={form.sector}
                onChange={handleChange}
                {...errorProps('sector')}
              >
                {ALLOWED_SECTORS.map((sec) => (
                  <option key={sec} value={sec}>
                    {sec}
                  </option>
                ))}
              </select>
              <FieldErrors id="customer-sector-errors" errors={fieldErrors.sector} />
            </div>

            <button type="submit" className="btn-primary" disabled={submitting}>
              {submitting ? 'Saving customer…' : 'Add Customer'}
            </button>
          </form>
        </div>

        <div className="system-panel">
          <h2 className="panel-title">Registered Customers ({customers.length})</h2>
          {customers.length === 0 ? (
            <p className="empty-state">No customers registered yet. Use the form on the left to add the first one.</p>
          ) : (
            <div className="table-wrapper">
              <table className="customers-table">
                <thead>
                  <tr>
                    <th>Customer Name</th>
                    <th>Package</th>
                    <th>Sector</th>
                    <th>Email</th>
                    <th>Phone</th>
                  </tr>
                </thead>
                <tbody>
                  {customers.map((customer) => (
                    <tr key={customer.id}>
                      <td>
                        <strong>{customer.fullName}</strong>
                      </td>
                      <td>
                        <span className="package-pill">{customer.internetPackage}</span>
                      </td>
                      <td>{customer.sector}</td>
                      <td>{customer.email}</td>
                      <td>{customer.phone}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </section>
  )
}

export default SystemScreen