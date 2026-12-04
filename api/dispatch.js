import app from '../server/src/app.js'

export default function handler(request, response) {
  const url = new URL(request.url || '/', 'http://localhost')
  const backendPath = url.searchParams.get('__jewelpro_path')

  if (!backendPath || !/^v1(?:\/|$)/.test(backendPath)) {
    return response.status(400).json({
      error: { code: 'INVALID_API_ROUTE', message: 'Invalid API route.' },
    })
  }

  url.pathname = `/api/${backendPath.replace(/^\/+/, '')}`
  url.searchParams.delete('__jewelpro_path')
  request.url = `${url.pathname}${url.search}`

  return app(request, response)
}
