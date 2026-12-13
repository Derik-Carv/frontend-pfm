import { apiRequest } from './api'

export type PixKeyType = 'cnpj' | 'email' | 'phone' | 'evp'
export type SmtpProviderId =
  | 'hostinger'
  | 'locaweb'
  | 'kinghost'
  | 'zoho'
  | 'gmail'
  | 'outlook'
  | 'uol'
  | 'terra'

export type SmtpProviderOption = {
  id: SmtpProviderId
  label: string
  host: string
  port: number
  requiresAppPassword: boolean
}

export const SMTP_PROVIDER_OPTIONS: SmtpProviderOption[] = [
  { id: 'hostinger', label: 'Hostinger', host: 'smtp.hostinger.com', port: 465, requiresAppPassword: false },
  { id: 'locaweb', label: 'Locaweb', host: 'email-ssl.com.br', port: 465, requiresAppPassword: false },
  { id: 'kinghost', label: 'KingHost', host: 'smtp.kinghost.net', port: 465, requiresAppPassword: false },
  { id: 'zoho', label: 'Zoho Mail', host: 'smtp.zoho.com', port: 465, requiresAppPassword: true },
  { id: 'gmail', label: 'Google Workspace / Gmail', host: 'smtp.gmail.com', port: 465, requiresAppPassword: true },
  { id: 'outlook', label: 'Microsoft 365 / Outlook', host: 'smtp.office365.com', port: 587, requiresAppPassword: true },
  { id: 'uol', label: 'UOL Host', host: 'smtps.uol.com.br', port: 465, requiresAppPassword: false },
  { id: 'terra', label: 'Terra Empresas', host: 'smtp.terra.com.br', port: 465, requiresAppPassword: false },
]

export type Company = {
  id: string
  registeredCompanyName: string
  tradeName: string
  cnpj?: string | null
  accountType?: 'business' | 'personal'
  allowManualFinanceCodes?: boolean
  email?: string | null
  phone?: string | null
  pixKeyType?: PixKeyType | null
  pixKey?: string | null
  pixBankName?: string | null
  smtpProvider?: SmtpProviderId | null
  smtpUser?: string | null
  smtpConfigured?: boolean
  smtpUpdatedAt?: string | null
  billingSmtpProvider?: SmtpProviderId | null
  billingSmtpUser?: string | null
  billingSmtpConfigured?: boolean
  billingSmtpUpdatedAt?: string | null
  motherId?: string | null
  active: boolean
}

export type CompaniesMeResponse = {
  message: string
  activeCompanyId?: string
  accountType?: 'business' | 'personal'
  isMother: boolean
  isConsolidated: boolean
  companies: Company[]
}

export type CreateBranchPayload = {
  registeredCompanyName: string
  tradeName: string
  cnpj: string
  email?: string
  phone?: string
}

export type CreateMotherPayload = {
  registeredCompanyName: string
  tradeName: string
  cnpj: string
  email?: string
  phone?: string
  admin?: {
    name: string
    surname: string
    email: string
    cpf: string
    password: string
    username?: string
  }
}

export type UpdateCompanyPayload = {
  registeredCompanyName?: string
  tradeName?: string
  email?: string | null
  phone?: string | null
  active?: boolean
  allowManualFinanceCodes?: boolean
}

export type UpdateMyCompanySettingsPayload = {
  allowManualFinanceCodes?: boolean
  email?: string | null
  phone?: string | null
  pixKeyType?: PixKeyType | null
  pixKey?: string | null
  pixBankName?: string | null
}

export async function updateMyCompanySettings(
  token: string,
  payload: UpdateMyCompanySettingsPayload,
): Promise<{ message: string; company: Company }> {
  return apiRequest('/companies/me/settings', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export type SmtpPurpose = 'default' | 'billing'

export type UpdateCompanySmtpPayload = {
  purpose?: SmtpPurpose
  provider: SmtpProviderId
  smtpUser: string
  smtpPassword: string
  currentPassword: string
  acceptDedicatedAccountNotice: true
}

export async function saveCompanySmtp(
  token: string,
  payload: UpdateCompanySmtpPayload,
): Promise<{ message: string; company: Company }> {
  return apiRequest('/companies/me/smtp', {
    method: 'PUT',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export async function testCompanySmtp(
  token: string,
  purpose: SmtpPurpose = 'default',
): Promise<{ message: string; purpose?: SmtpPurpose; provider: SmtpProviderId; smtpUser: string }> {
  return apiRequest(`/companies/me/smtp/test?purpose=${encodeURIComponent(purpose)}`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  })
}

export async function removeCompanySmtp(
  token: string,
  purpose: SmtpPurpose = 'default',
): Promise<{ message: string; company: Company }> {
  return apiRequest(`/companies/me/smtp?purpose=${encodeURIComponent(purpose)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${token}` },
  })
}

export async function createPersonalWorkspace(
  token: string,
  payload: { tradeName?: string } = {},
): Promise<{ message: string; company: Company }> {
  return apiRequest('/companies/personal', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export type CompanyUser = {
  id: string
  name: string
  surname: string
  username: string
  email?: string | null
  cpf: string
  roleId: string
  roleName: 'company_admin' | 'manager' | 'finance' | 'observer' | 'colaborator' | string
  primaryCompanyId: string | null
  companyName?: string | null
  active: boolean
  passwordChangeRequired: boolean
  createdAt: string
}

export type CreateCompanyUserPayload = {
  name: string
  surname: string
  email: string
  cpf: string
  password: string
  roleName: 'company_admin' | 'manager' | 'finance' | 'observer' | 'colaborator'
  companyId?: string
  username?: string
}

export type UpdateCompanyUserPayload = {
  name?: string
  surname?: string
  email?: string
  roleName?: 'company_admin' | 'manager' | 'finance' | 'observer' | 'colaborator'
  companyId?: string
  active?: boolean
  password?: string
}

export async function getMyCompanies(token: string): Promise<CompaniesMeResponse> {
  return apiRequest<CompaniesMeResponse>('/companies/me', {
    headers: { Authorization: `Bearer ${token}` },
  })
}

export async function createMotherCompany(
  token: string,
  payload: CreateMotherPayload,
): Promise<{ message: string; company: Company; adminUser?: { id: string; username: string; role: string } }> {
  return apiRequest('/companies/mothers', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export async function updateMotherCompany(
  token: string,
  id: string,
  payload: UpdateCompanyPayload,
): Promise<{ message: string; company: Company }> {
  return apiRequest(`/companies/mothers/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export async function listBranches(token: string): Promise<{ message: string; companies: Company[] }> {
  return apiRequest('/companies/branches', {
    headers: { Authorization: `Bearer ${token}` },
  })
}

export async function createBranch(
  token: string,
  motherId: string,
  payload: CreateBranchPayload,
): Promise<{ message: string; company: Company }> {
  return apiRequest<{ message: string; company: Company }>('/companies/branches', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'x-company-id': motherId,
    },
    body: JSON.stringify(payload),
  })
}

export async function updateBranchCompany(
  token: string,
  id: string,
  payload: UpdateCompanyPayload,
): Promise<{ message: string; company: Company }> {
  return apiRequest(`/companies/branches/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export async function getCompanyUsers(token: string): Promise<{ message: string; users: CompanyUser[] }> {
  return apiRequest('/companies/users', {
    headers: { Authorization: `Bearer ${token}` },
  })
}

export async function createCompanyUser(
  token: string,
  payload: CreateCompanyUserPayload,
): Promise<{ message: string; user: CompanyUser }> {
  return apiRequest('/companies/users', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}

export async function updateCompanyUser(
  token: string,
  id: string,
  payload: UpdateCompanyUserPayload,
): Promise<{ message: string; user: CompanyUser }> {
  return apiRequest(`/companies/users/${encodeURIComponent(id)}`, {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${token}` },
    body: JSON.stringify(payload),
  })
}
