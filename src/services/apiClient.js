import axios from 'axios'
import { clearSession, getSession, saveSession, toSession } from '../features/auth/services/session'

/**
 * Single HTTP client for the backend.
 *
 * - Adds the bearer token and an X-Trace-Id to every request.
 * - Unwraps the standard envelope {success, code, message, data, errors, traceId}: callers get
 *   `data` directly, failures become an ApiError.
 * - On 401 it refreshes the session once (concurrent requests wait for the same refresh), then
 *   retries; if refresh fails the user is sent to the login page.
 */
const baseURL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'

export class ApiError extends Error {
  constructor({ status, code, message, errors, traceId }) {
    super(message || 'Something went wrong')
    this.status = status
    this.code = code
    this.errors = errors ?? []
    this.traceId = traceId
  }

  /** Field errors as { fieldName: message } for forms. */
  fieldErrors() {
    return Object.fromEntries(this.errors.map((e) => [e.field, e.message]))
  }
}

const client = axios.create({ baseURL, timeout: 30000, headers: { 'Content-Type': 'application/json' } })

/**
 * 16 hex characters for X-Trace-Id. crypto.getRandomValues works on plain HTTP too;
 * crypto.randomUUID only exists on HTTPS / localhost and broke every call on an HTTP site.
 */
function traceId() {
  return Array.from(crypto.getRandomValues(new Uint8Array(8)), (b) => b.toString(16).padStart(2, '0')).join('')
}

client.interceptors.request.use((config) => {
  const session = getSession()
  if (session?.accessToken && !config.skipAuth) {
    config.headers.Authorization = `Bearer ${session.accessToken}`
  }
  config.headers['X-Trace-Id'] = traceId()
  return config
})

let refreshing = null

async function refreshSession() {
  const session = getSession()
  if (!session?.refreshToken) throw new Error('No session')
  const res = await client.post('/auth/refresh', { refreshToken: session.refreshToken }, { skipAuth: true, _retry: true })
  saveSession(toSession(res.data.data))
}

client.interceptors.response.use(
  (response) => response,
  async (error) => {
    const { config, response } = error
    const isAuthCall = config?.url?.startsWith('/auth/login') || config?.url?.startsWith('/auth/refresh')
    if (response?.status === 401 && !config._retry && !isAuthCall && getSession()) {
      config._retry = true
      try {
        refreshing = refreshing ?? refreshSession().finally(() => { refreshing = null })
        await refreshing
        return client(config)
      } catch {
        clearSession()
        window.location.assign('/login?expired=1')
      }
    }
    const body = typeof response?.data === 'object' ? response.data : null
    return Promise.reject(new ApiError({
      status: response?.status,
      code: body?.code ?? (response ? 'HTTP_' + response.status : 'NETWORK'),
      message: body?.message ?? fallbackMessage(response?.status),
      errors: body?.errors,
      traceId: body?.traceId,
    }))
  },
)

/** Used when the response is not our JSON envelope (proxy pages, network failures). */
function fallbackMessage(status) {
  if (!status) return 'Cannot reach the server. Check your connection.'
  if (status === 429) return 'Too many requests. Please wait a minute and try again.'
  if (status === 403) return 'You do not have permission for this action.'
  if (status >= 502 && status <= 504) return 'The service is temporarily unavailable. Please try again shortly.'
  return `Request failed (HTTP ${status}).`
}

/** Thin helpers that return the envelope's `data`. */
export const api = {
  /**
   * Multipart upload. Content-Type must be overridden: with the default application/json header axios
   * would convert the FormData to JSON. The browser then sets the multipart boundary itself.
   */
  upload: (url, formData, onProgress) => client.post(url, formData, {
    headers: { 'Content-Type': 'multipart/form-data' },
    timeout: 120000,
    onUploadProgress: onProgress ? (e) => e.total && onProgress(Math.round((e.loaded / e.total) * 100)) : undefined,
  }).then((r) => r.data.data),
  /** Authenticated file download: fetches as a Blob and saves it with the server's file name. */
  download: async (url, fallbackName = 'document') => {
    const r = await client.get(url, { responseType: 'blob' })
    const cd = r.headers['content-disposition'] ?? ''
    const name = /filename="?([^";]+)"?/.exec(cd)?.[1] ?? fallbackName
    const href = URL.createObjectURL(r.data)
    const a = Object.assign(document.createElement('a'), { href, download: name })
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 10000)
  },
  get: (url, params) => client.get(url, { params }).then((r) => r.data.data),
  post: (url, body, config) => client.post(url, body, config).then((r) => r.data.data),
  put: (url, body) => client.put(url, body).then((r) => r.data.data),
  patch: (url, body) => client.patch(url, body).then((r) => r.data.data),
  delete: (url, params) => client.delete(url, { params }).then((r) => r.data.data),
}

export default client
