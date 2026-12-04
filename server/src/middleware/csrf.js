import { timingSafeEqual } from 'node:crypto'

const safeMethods = new Set(['GET', 'HEAD', 'OPTIONS'])

function matches(expected, actual) {
  if (typeof expected !== 'string' || typeof actual !== 'string') return false
  const expectedBytes = Buffer.from(expected)
  const actualBytes = Buffer.from(actual)
  return expectedBytes.length === actualBytes.length && timingSafeEqual(expectedBytes, actualBytes)
}

export function csrfProtection(request, response, next) {
  if (safeMethods.has(request.method)) return next()

  if (!matches(request.session?.csrfToken, request.get('x-csrf-token'))) {
    return response.status(403).json({
      error: { code: 'CSRF_INVALID', message: 'Refresh the page and try again.' },
    })
  }

  return next()
}
