const configuredApiUrl = (import.meta.env.VITE_API_URL || '')
  .trim()
  .replace(/\/+$/, '')
  .replace(/\/api\/v1$/, '')
const API_PREFIX = '/api/v1'
const API_BASE_URL = `${configuredApiUrl}${API_PREFIX}`

export function getApiUrl(path) {
  return `${configuredApiUrl}${path.startsWith('/') ? path : `/${path}`}`
}

async function readApiResponse(response) {
  if (response.status === 204) return {}

  let bodyText
  try {
    bodyText = await response.text()
  } catch {
    throw new Error(`Não foi possível ler a resposta da API (HTTP ${response.status}).`)
  }

  let result = {}
  if (bodyText.trim()) {
    try {
      result = JSON.parse(bodyText)
    } catch {
      if (!response.ok) {
        throw new Error(`A API retornou HTTP ${response.status} com uma resposta não JSON.`)
      }
      throw new Error(`A API retornou uma resposta inválida (HTTP ${response.status}).`)
    }
  }

  if (!result || typeof result !== 'object' || Array.isArray(result)) {
    throw new Error(`A API retornou uma resposta inválida (HTTP ${response.status}).`)
  }
  if (!response.ok) {
    throw new Error(result.message || `Não foi possível concluir a operação (HTTP ${response.status}).`)
  }
  return result
}

async function requestApi(path, options = {}) {
  const method = (options.method || 'GET').toUpperCase()
  const headers = new Headers(options.headers || {})
  const isMultipart = typeof FormData !== 'undefined' && options.body instanceof FormData
  if (options.body != null && !isMultipart && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json')
  }

  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    const csrfResponse = await fetch(`${API_BASE_URL}/auth/csrf`, {
      credentials: 'include',
      cache: 'no-store',
    })
    const csrfResult = await readApiResponse(csrfResponse)
    if (typeof csrfResult.data?.csrfToken !== 'string' || !csrfResult.data.csrfToken) {
      throw new Error('A API não forneceu um token CSRF válido.')
    }
    headers.set('X-CSRF-Token', csrfResult.data.csrfToken)
  }

  return fetch(`${API_BASE_URL}${path}`, {
    ...options,
    method,
    credentials: 'include',
    headers,
  })
}

// Cadastro de empresa
export async function registerCompany(companyData) {
  const response = await requestApi('/auth/register/company', {
    method: 'POST',
    body: JSON.stringify(companyData),
  })
  const result = await readApiResponse(response)
  return result.data
}

// Cadastro de motorista PJ
export async function registerDriver(driverData) {
  const requestBody = driverData.fotoPerfil
    ? (() => {
      const body = new FormData()
      for (const [key, value] of Object.entries(driverData)) {
        if (key === 'fotoPerfil') body.append(key, value)
        else if (key === 'veiculos') body.append(key, JSON.stringify(value))
        else if (value != null) body.append(key, String(value))
      }
      return body
    })()
    : JSON.stringify(driverData)
  const response = await requestApi('/auth/register/driver', {
    method: 'POST',
    body: requestBody,
  })
  const result = await readApiResponse(response)
  return result.data
}

// Login
export async function loginUser(credentials) {
  const response = await requestApi('/auth/login', {
    method: 'POST',
    body: JSON.stringify(credentials),
  })
  const result = await readApiResponse(response)
  return result.data
}

async function demandRequest(path, options = {}) {
  const response = await requestApi(path, options)
  return readApiResponse(response)
}
export async function getCurrentUser() {
  return (await demandRequest('/auth/me')).data.usuario
}

export async function logoutUser() {
  return demandRequest('/auth/logout', { method: 'POST' })
}

export async function getCompanyDemandSummary() {
  return (await demandRequest('/companies/me/demands/summary')).data
}

export async function listCompanyDemands({ group = 'ativas', page = 1, limit = 10 } = {}) {
  return demandRequest(`/companies/me/demands?grupo=${group}&page=${page}&limit=${limit}`)
}

export async function getCompanyDemand(id) {
  return (await demandRequest(`/companies/me/demands/${id}`)).data
}

export async function createCompanyDemand(demand) {
  return (await demandRequest('/companies/me/demands', {
    method: 'POST', body: JSON.stringify(demand),
  })).data
}

export async function updateCompanyDemand(id, demand) {
  return (await demandRequest(`/companies/me/demands/${id}`, {
    method: 'PATCH', body: JSON.stringify(demand),
  })).data
}

export async function updateCompanyDemandStatus(id, status) {
  return (await demandRequest(`/companies/me/demands/${id}/status`, {
    method: 'PATCH', body: JSON.stringify({ status }),
  })).data
}

export async function cancelCompanyDemand(id) {
  return (await demandRequest(`/companies/me/demands/${id}/cancel`, { method: 'POST' })).data
}

export async function listDemandInterests(id) {
  return (await demandRequest(`/companies/me/demands/${id}/interests`)).data
}

export async function respondToDemandInterest(demandId, interestId, status) {
  return (await demandRequest(`/companies/me/demands/${demandId}/interests/${interestId}`, {
    method: 'PATCH', body: JSON.stringify({ status }),
  })).data
}

export async function getDriverServiceSummary() {
  return (await demandRequest('/drivers/me/services/summary')).data
}

export async function listDriverDemands({ page = 1, limit = 20 } = {}) {
  return demandRequest(`/drivers/me/demands?page=${page}&limit=${limit}`)
}

export async function listDriverServices(group = 'ativas') {
  return (await demandRequest(`/drivers/me/services?grupo=${group}`)).data
}

export async function submitDriverInterest(demandId, veiculoId) {
  return (await demandRequest(`/demands/${demandId}/interests`, {
    method: 'POST', body: JSON.stringify(veiculoId ? { veiculoId } : {}),
  })).data
}

export async function completeDriverService(demandId, formData) {
  return (await demandRequest(`/drivers/me/services/${demandId}/complete`, {
    method: 'POST', body: formData,
  })).data
}

export async function getDriverProfile() {
  return (await demandRequest('/drivers/me')).data
}

export async function updateDriverProfile(fields) {
  return (await demandRequest('/drivers/me', { method: 'PATCH', body: JSON.stringify(fields) })).data
}

export async function uploadDriverPhoto(file) {
  const body = new FormData()
  body.set('fotoPerfil', file)
  return (await demandRequest('/drivers/me/photo', { method: 'PUT', body })).data
}

export async function searchCompanyDrivers({ q = '', page = 1, limit = 20 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  if (q.trim()) params.set('q', q.trim())
  return demandRequest(`/drivers?${params.toString()}`)
}

export async function getAdminSummary() {
  return (await demandRequest('/admin/dashboard/summary')).data
}

export async function listAdminUsers(filters = {}) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null).map(([key, value]) => [key, String(value)]))
  return demandRequest(`/admin/users?${params.toString()}`)
}

export async function getAdminUser(id) {
  return (await demandRequest(`/admin/users/${id}`)).data
}

export async function updateAdminUserStatus(id, status) {
  return (await demandRequest(`/admin/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) })).data
}

export async function listAdminDemands(filters = {}) {
  const params = new URLSearchParams(Object.entries(filters).filter(([, value]) => value !== '' && value != null).map(([key, value]) => [key, String(value)]))
  return demandRequest(`/admin/demands?${params.toString()}`)
}

export async function getAdminDemoSummary() {
  return (await demandRequest('/admin-demo/summary')).data
}

export async function listAdminDemoUsers({ page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  return demandRequest('/admin-demo/users?' + params.toString())
}

export async function listAdminDemoDemands({ page = 1, limit = 10 } = {}) {
  const params = new URLSearchParams({ page: String(page), limit: String(limit) })
  return demandRequest('/admin-demo/demands?' + params.toString())
}

export async function getAdminDemand(id) {
  return (await demandRequest(`/admin/demands/${id}`)).data
}
