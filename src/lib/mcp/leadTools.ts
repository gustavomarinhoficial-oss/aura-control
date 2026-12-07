import { createServiceClient } from '@/lib/supabase/server'
import { ToolError } from './errors'
import type { Tool } from './tools'

// Pipeline de Leads pelo conector: o Claude monta a lista de prospecção e joga os leads no Outbound,
// todos na etapa "Entrada de leads" (origem "Prospecção ativa", valor esperado vazio).
// Mesmo escopo "conteudo" das outras ferramentas. Não edita nem apaga leads.

const BASE_URL = (process.env.PUBLIC_BASE_URL || 'https://hub.owlcreative.club').replace(/\/$/, '')
const fail = (msg: string): never => { throw new ToolError(msg) }
const todayBR = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
const brDate = (ts: string | null | undefined) => (ts ? new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' }) : null)

const FUNNEL_LABEL: Record<string, string> = { inbound: 'Inbound', outbound: 'Outbound', indicacao: 'Indicações e soltos' }
const STAGE_LABEL: Record<string, string> = {
  novo_lead: 'Novo lead', contato: 'Contato feito', reuniao: 'Reunião',
  entrada: 'Entrada de leads', tentando: 'Tentando contato', contato_empresa: 'Contato realizado com a empresa',
  contato_decisor: 'Contato realizado com o decisor', reuniao_agendada: 'Reunião agendada',
  proposta: 'Proposta enviada', negociacao: 'Negociação', fechado: 'Fechado', perdido: 'Perdido',
}

// pra achar repetido: só os dígitos do telefone (sem o 55) e o nome da empresa sem acento/maiúscula
const phoneKey = (p: string | null | undefined) => {
  const d = (p ?? '').replace(/\D/g, '')
  return d.length > 11 && d.startsWith('55') ? d.slice(2) : d
}
const nameKey = (n: string | null | undefined) => (n ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '')

interface LeadRow {
  id: string; company_name: string; contact_name: string | null; contact_phone: string | null; instagram: string | null
  origem: string | null; stage: string; funnel?: string | null; notes: string | null; estimated_value: number | null; created_at: string
}

const shapeLead = (l: LeadRow) => ({
  id: l.id,
  empresa: l.company_name,
  contato: l.contact_name,
  whatsapp: l.contact_phone,
  instagram: l.instagram,
  funil: FUNNEL_LABEL[l.funnel ?? 'inbound'] ?? l.funnel,
  etapa: STAGE_LABEL[l.stage] ?? l.stage,
  origem: l.origem,
  observacoes: l.notes,
  criado_em: brDate(l.created_at),
})

const optStr = (v: unknown, name: string, i: number, max: number): string | null => {
  if (v === undefined || v === null || v === '') return null
  if (typeof v !== 'string') return fail(`Lead ${i + 1}: "${name}" deve ser texto.`)
  if (v.length > max) return fail(`Lead ${i + 1}: "${name}" passou de ${max} caracteres.`)
  return v.trim() || null
}

export const LEAD_TOOLS: Tool[] = [
  {
    name: 'listar_leads',
    description: 'Lista os leads do Pipeline (empresa, contato, WhatsApp, funil e etapa). Use antes de criar, pra não repetir empresa que já está no pipeline. Filtros opcionais: funil e busca por nome.',
    inputSchema: {
      type: 'object',
      properties: {
        funil: { type: 'string', enum: ['inbound', 'outbound', 'indicacao'], description: 'Filtrar por funil, opcional.' },
        busca: { type: 'string', description: 'Parte do nome da empresa ou do contato, opcional.' },
        limite: { type: 'number', description: 'Máximo de leads (padrão 200, máximo 1000).' },
      },
      additionalProperties: false,
    },
    async run(a) {
      const db = createServiceClient()
      if (a.funil !== undefined && !['inbound', 'outbound', 'indicacao'].includes(String(a.funil))) return fail('"funil" deve ser inbound, outbound ou indicacao.')
      const limite = a.limite === undefined ? 200 : Number.isInteger(a.limite) && (a.limite as number) > 0 ? Math.min(a.limite as number, 1000) : fail('"limite" deve ser um número inteiro maior que zero.')
      const { data, error } = await db.from('leads').select('*').order('created_at', { ascending: false }).limit(3000)
      if (error) return fail(`Erro ao listar leads: ${error.message}`)
      let rows = (data ?? []) as LeadRow[]
      if (a.funil) rows = rows.filter(l => (l.funnel ?? 'inbound') === a.funil)
      if (typeof a.busca === 'string' && a.busca.trim()) {
        const k = nameKey(a.busca)
        rows = rows.filter(l => nameKey(l.company_name).includes(k) || nameKey(l.contact_name).includes(k))
      }
      return { total: rows.length, mostrando: Math.min(rows.length, limite), leads: rows.slice(0, limite).map(shapeLead) }
    },
  },
  {
    name: 'criar_leads_outbound',
    description: 'Coloca uma lista de leads de prospecção no Pipeline, funil Outbound, etapa "Entrada de leads" (origem Prospecção ativa, valor esperado vazio). Aceita vários de uma vez. Empresa ou WhatsApp que já está no pipeline é pulado e avisado.',
    inputSchema: {
      type: 'object',
      properties: {
        leads: {
          type: 'array',
          description: 'Lista de leads (até 200 por chamada).',
          items: {
            type: 'object',
            properties: {
              empresa: { type: 'string', description: 'Nome da empresa (obrigatório).' },
              contato: { type: 'string', description: 'Nome do responsável/decisor, opcional.' },
              whatsapp: { type: 'string', description: 'WhatsApp com DDD, ex.: 21999998888. Opcional.' },
              instagram: { type: 'string', description: '@ ou link do Instagram, opcional.' },
              observacoes: { type: 'string', description: 'Notas da pesquisa (especialidade, bairro, o que viu no perfil...), opcional.' },
            },
            required: ['empresa'],
            additionalProperties: false,
          },
        },
      },
      required: ['leads'],
      additionalProperties: false,
    },
    async run(a) {
      if (!Array.isArray(a.leads) || a.leads.length === 0) return fail('Envie pelo menos um lead em "leads".')
      if (a.leads.length > 200) return fail('No máximo 200 leads por chamada. Divida a lista.')

      // valida tudo antes de gravar
      const input = a.leads.map((raw, i) => {
        if (!raw || typeof raw !== 'object') return fail(`Lead ${i + 1}: formato inválido.`)
        const l = raw as Record<string, unknown>
        if (typeof l.empresa !== 'string' || !l.empresa.trim()) return fail(`Lead ${i + 1}: informe "empresa".`)
        if (l.empresa.length > 200) return fail(`Lead ${i + 1}: "empresa" passou de 200 caracteres.`)
        const whatsapp = optStr(l.whatsapp, 'whatsapp', i, 40)
        if (whatsapp && phoneKey(whatsapp).length < 10) return fail(`Lead ${i + 1} (${l.empresa}): WhatsApp "${whatsapp}" incompleto. Use DDD + número, ex.: 21999998888.`)
        return {
          empresa: l.empresa.trim(),
          contato: optStr(l.contato, 'contato', i, 120),
          whatsapp,
          instagram: optStr(l.instagram, 'instagram', i, 200),
          observacoes: optStr(l.observacoes, 'observacoes', i, 2000),
        }
      })

      const db = createServiceClient()
      const { data: existing, error: e1 } = await db.from('leads').select('id, company_name, contact_phone, stage, funnel')
      if (e1) return fail(`Erro ao ler o pipeline: ${e1.message}`)
      const byName = new Map<string, { company_name: string; stage: string; funnel?: string | null }>()
      const byPhone = new Map<string, { company_name: string; stage: string; funnel?: string | null }>()
      for (const l of (existing ?? []) as { company_name: string; contact_phone: string | null; stage: string; funnel?: string | null }[]) {
        byName.set(nameKey(l.company_name), l)
        const pk = phoneKey(l.contact_phone)
        if (pk.length >= 10) byPhone.set(pk, l)
      }

      const pulados: { empresa: string; motivo: string }[] = []
      const toInsert: typeof input = []
      for (const l of input) {
        const dupe = byName.get(nameKey(l.empresa)) ?? (l.whatsapp ? byPhone.get(phoneKey(l.whatsapp)) : undefined)
        if (dupe) {
          pulados.push({ empresa: l.empresa, motivo: `já está no pipeline como "${dupe.company_name}" (${FUNNEL_LABEL[dupe.funnel ?? 'inbound']} · ${STAGE_LABEL[dupe.stage] ?? dupe.stage})` })
          continue
        }
        toInsert.push(l)
        byName.set(nameKey(l.empresa), { company_name: l.empresa, stage: 'entrada', funnel: 'outbound' }) // repetido dentro da própria lista
        if (l.whatsapp) byPhone.set(phoneKey(l.whatsapp), { company_name: l.empresa, stage: 'entrada', funnel: 'outbound' })
      }

      let criados: LeadRow[] = []
      if (toInsert.length) {
        const rows = toInsert.map(l => ({
          company_name: l.empresa,
          contact_name: l.contato,
          contact_phone: l.whatsapp,
          instagram: l.instagram,
          notes: l.observacoes,
          origem: 'Prospecção ativa',
          estimated_value: null,
          funnel: 'outbound',
          stage: 'entrada',
          cadence_step: 0,
          cadence_started_at: todayBR(),
        }))
        const { data, error } = await db.from('leads').insert(rows).select('*')
        if (error) return fail(`Erro ao criar os leads (nenhum foi criado): ${error.message}`)
        criados = (data ?? []) as LeadRow[]
      }

      return {
        criados: criados.length,
        pulados: pulados.length,
        onde: 'Pipeline → aba Outbound → Entrada de leads',
        link_pipeline: `${BASE_URL}/pipeline`,
        leads_criados: criados.map(shapeLead),
        leads_pulados: pulados,
      }
    },
  },
]
