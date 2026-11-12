import { Capacitor, CapacitorHttp } from '@capacitor/core'

const UNREACHABLE_MESSAGE = 'Mainstream is temporarily unreachable. The app will retry safe requests automatically. Check your connection and try again shortly.'
const RETRYABLE_STATUS = new Set([500, 502, 503, 504])
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

const wait = (ms) => new Promise((resolve) => window.setTimeout(resolve, ms))

function isFormData(body) {
  return typeof FormData !== 'undefined' && body instanceof FormData
}

async function nativeHttpFetch(url, options, timeoutMs, abortSignal) {
  const headers = new Headers(options.headers)
  let data = options.body

  if (typeof data === 'string' && headers.get('content-type')?.includes('application/json')) {
    try {
      data = JSON.parse(data)
    } catch {
      // Keep non-JSON strings as-is; CapacitorHttp accepts string request bodies.
    }
  }

  const request = CapacitorHttp.request({
    url: String(url),
    method: (options.method || 'GET').toUpperCase(),
    headers: Object.fromEntries(headers.entries()),
    data,
    connectTimeout: timeoutMs,
    readTimeout: timeoutMs,
  })

  const response = await Promise.race([
    request,
    new Promise((_, reject) => {
      const fail = () => reject(abortSignal.reason || new DOMException('Request timed out.', 'AbortError'))
      if (abortSignal.aborted) fail()
      else abortSignal.addEventListener('abort', fail, { once: true })
    }),
  ])

  const responseHeaders = new Headers(response.headers || {})
  const body = response.status === 204 || response.data == null
    ? null
    : typeof response.data === 'string'
      ? response.data
      : JSON.stringify(response.data)

  return new Response(body, {
    status: response.status,
    headers: responseHeaders,
  })
}

export async function apiFetch(url, options = {}, { retryNetwork = false, timeoutMs = 12000 } = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const retrySafe = SAFE_METHODS.has(method) || retryNetwork
  const maxAttempts = SAFE_METHODS.has(method) ? 3 : retryNetwork ? 2 : 1

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const controller = new AbortController()
    let timedOut = false
    const abortFromCaller = () => controller.abort(options.signal?.reason)
    if (options.signal?.aborted) throw options.signal.reason || new DOMException('Request cancelled.', 'AbortError')
    options.signal?.addEventListener('abort', abortFromCaller, { once: true })
    const timeout = window.setTimeout(() => {
      timedOut = true
      controller.abort()
    }, timeoutMs)

    try {
      const requestOptions = { ...options, signal: controller.signal }
      const useNativeHttp = Capacitor.isNativePlatform() && !isFormData(options.body)
      const response = useNativeHttp
        ? await nativeHttpFetch(url, requestOptions, timeoutMs, controller.signal)
        : await fetch(url, requestOptions)
      if (retrySafe && RETRYABLE_STATUS.has(response.status) && attempt < maxAttempts - 1) {
        await wait(350 * (attempt + 1))
        continue
      }
      return response
    } catch (error) {
      if (options.signal?.aborted) throw options.signal.reason || error
      if (attempt >= maxAttempts - 1) {
        const detail = error?.message ? `\nConnection detail: ${error.message}` : ''
        throw new Error(`${UNREACHABLE_MESSAGE}${detail}`, { cause: error })
      }
      await wait(timedOut ? 500 * (attempt + 1) : 350 * (attempt + 1))
    } finally {
      window.clearTimeout(timeout)
      options.signal?.removeEventListener('abort', abortFromCaller)
    }
  }

  throw new Error(UNREACHABLE_MESSAGE)
}
