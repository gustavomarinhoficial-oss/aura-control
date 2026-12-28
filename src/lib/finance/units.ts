// Frentes de negócio da OWL. Tudo fica no mesmo financeiro; a frente só separa a visão.
export type BusinessUnit = 'brands' | 'creators' | 'films'

export const BUSINESS_UNITS: Record<BusinessUnit, { label: string; short: string; color: string; hint: string }> = {
  brands:   { label: 'OWL Brands',   short: 'Brands',   color: 'var(--ink)', hint: 'empresas (gestão, conteúdo, tráfego)' },
  creators: { label: 'OWL Creators', short: 'Creators', color: '#c084fc', hint: 'comissão de agenciamento de creators' },
  films:    { label: 'OWL Films',    short: 'Films',    color: '#f59e0b', hint: 'coberturas de evento' },
}

export const UNIT_KEYS = Object.keys(BUSINESS_UNITS) as BusinessUnit[]

export const isUnit = (v: unknown): v is BusinessUnit => typeof v === 'string' && v in BUSINESS_UNITS

// Lançamentos antigos (sem a coluna) contam como OWL Brands
export const unitOf = (r: { business_unit?: string | null }): BusinessUnit => (isUnit(r.business_unit) ? r.business_unit : 'brands')

export const UNIT_MIGRATION_ERROR = 'Falta rodar o SQL das frentes (OWL Brands / Creators / Films, migration 069) no Supabase.'
