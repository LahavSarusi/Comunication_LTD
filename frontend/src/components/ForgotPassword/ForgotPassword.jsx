import { useEffect, useState } from 'react'
import { getPasswordPolicy, requestPasswordReset, verifyResetCode, resetPassword, parseResetError } from '../../api/client.js'
import { getPasswordRules } from '../../validation/registerSchema.js'
import '../Register/Register.css'

// This state is discarded on navigation/reload. No recovery secret is put in
// localStorage, sessionStorage, URLs or browser history.
function ForgotPassword({ onLogin }) {
  const [step, setStep] = useState('request')
  const [email, setEmail] = useState('')
  const [code, setCode] = useState('')
  const [resetToken, setResetToken] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [policy, setPolicy] = useState(null)
  const [policyError, setPolicyError] = useState('')
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState({})
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    getPasswordPolicy({ signal: controller.signal }).then(setPolicy).catch(() => {
      if (!controller.signal.aborted) setPolicyError('Cannot load password rules. Please try again.')
    })
    return () => controller.abort()
  }, [])

  async function retryPolicy() {
    setBusy(true)
    try {
      setPolicy(await getPasswordPolicy())
      setPolicyError('')
    } catch {
      setPolicyError('Cannot load password rules. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  function restart() {
    setStep('request')
    setCode('')
    setResetToken('')
    setPassword('')
    setConfirmPassword('')
    setMessage('')
    setError('')
    setFieldErrors({})
  }

  async function submit(event) {
    event.preventDefault()
    if (busy) return
    setError('')
    setFieldErrors({})
    setBusy(true)
    try {
      if (step === 'request') {
        const normalized = email.trim().toLowerCase()
        const data = await requestPasswordReset(normalized)
        setEmail(normalized)
        setMessage(data.message)
        setStep('verify')
      } else if (step === 'verify') {
        const data = await verifyResetCode(email, code.trim().toLowerCase())
        setResetToken(data.resetToken)
        setCode('')
        setMessage('Code verified. Choose your new password within 10 minutes.')
        setStep('reset')
      } else if (step === 'reset') {
        if (!policy) return
        const unmet = getPasswordRules(policy).find((rule) => !rule.test(password))
        if (unmet) { setError(unmet.message); return }
        if (password !== confirmPassword) { setError('Passwords do not match'); return }
        const data = await resetPassword({ resetToken, password, confirmPassword })
        setResetToken('')
        setPassword('')
        setConfirmPassword('')
        setMessage(data.message)
        setStep('done')
      }
    } catch (err) {
      const parsed = parseResetError(err)
      setError(parsed.message)
      setFieldErrors(parsed.fieldErrors)
    } finally {
      setBusy(false)
    }
  }

  const titles = {
    request: 'Forgot password', verify: 'Enter your email code',
    reset: 'Reset your password', done: 'Password reset successful',
  }
  const fields = step === 'request'
    ? [{ name: 'email', label: 'Registered email address', type: 'email', value: email, set: setEmail, autoComplete: 'email', maxLength: 254 }]
    : step === 'verify'
      ? [{ name: 'code', label: '6-digit reset code', type: 'text', value: code, set: setCode, autoComplete: 'one-time-code', inputMode: 'numeric', maxLength: 6, pattern: '[0-9]{6}' }]
      : [
        { name: 'password', label: 'New password', type: 'password', value: password, set: setPassword, autoComplete: 'new-password', maxLength: policy?.maxLength },
        { name: 'confirmPassword', label: 'Confirm new password', type: 'password', value: confirmPassword, set: setConfirmPassword, autoComplete: 'new-password', maxLength: policy?.maxLength },
      ]

  return (
    <section className="register-card">
      <h1 className="register-title">{titles[step]}</h1>
      {step === 'request' && <p className="register-subtitle">Enter the email address you used to register. We will email you a code valid for 10 minutes.</p>}
      {message && <p className="register-success" role="status">{message}</p>}
      {step === 'verify' && <p className="field-hint">Copy the complete code from your email. You have up to 5 attempts. To request another code, wait at least one minute and start again.</p>}
      {error && <div className="alert alert-error" role="alert">{error}</div>}
      {step === 'reset' && policyError && (
        <div className="alert alert-error" role="alert">
          {policyError}
          <button type="button" className="btn-link" disabled={busy} onClick={retryPolicy}>Try again</button>
        </div>
      )}
      {step === 'done' ? (
        <button type="button" className="btn-primary" onClick={onLogin}>Go to login</button>
      ) : (
        <form className="register-form" onSubmit={submit}>
          {fields.map((field) => (
            <div className="field" key={field.name}>
              <label htmlFor={`recovery-${field.name}`}>{field.label}</label>
              <input
                id={`recovery-${field.name}`} name={field.name} type={field.type}
                value={field.value} onChange={(event) => { field.set(event.target.value); setError(''); setFieldErrors({}) }}
                autoComplete={field.autoComplete} inputMode={field.inputMode} maxLength={field.maxLength} pattern={field.pattern}
                autoCapitalize="none" spellCheck={false} required disabled={busy}
                aria-invalid={fieldErrors[field.name]?.length ? true : undefined}
                aria-describedby={fieldErrors[field.name]?.length ? `recovery-${field.name}-errors` : undefined}
              />
              {fieldErrors[field.name]?.length > 0 && (
                <ul className="field-errors" id={`recovery-${field.name}-errors`}>
                  {fieldErrors[field.name].map((item) => <li key={item}>{item}</li>)}
                </ul>
              )}
            </div>
          ))}
          {step === 'reset' && policy && (
            <ul className="password-rules" aria-label="Password requirements">
              {getPasswordRules(policy).map((rule) => (
                <li key={rule.id} className={rule.test(password) ? 'met' : ''}>{rule.label}</li>
              ))}
            </ul>
          )}
          <button type="submit" className="btn-primary" disabled={busy || (step === 'reset' && !policy)}>
            {busy ? 'Please wait…' : step === 'request' ? 'Send reset code' : step === 'verify' ? 'Verify code' : 'Save new password'}
          </button>
          {step !== 'request' && <button type="button" className="btn-link" onClick={restart} disabled={busy}>Start again</button>}
          <button type="button" className="btn-link" onClick={onLogin} disabled={busy}>Back to login</button>
        </form>
      )}
    </section>
  )
}

export default ForgotPassword
