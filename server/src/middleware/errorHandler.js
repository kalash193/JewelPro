export function notFoundHandler(_request, response) {
  response.status(404).json({
    error: { code: 'NOT_FOUND', message: 'The requested resource was not found.' },
  })
}

export function errorHandler(error, _request, response, _next) {
  if (response.headersSent) return

  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
    ? error.status
    : 500

  if (status === 500) console.error('Unhandled API error:', error.message)

  response.status(status).json({
    error: {
      code: status === 500 ? 'INTERNAL_ERROR' : (error.code ?? 'REQUEST_ERROR'),
      message: status === 500 ? 'An unexpected server error occurred.' : error.message,
    },
  })
}
