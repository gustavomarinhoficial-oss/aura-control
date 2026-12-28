'use client'

import { useEffect, useState } from 'react'
import { Plus, Trash2, Check, AlertTriangle, Bell, Mail, MessageCircle, Send, Save, AlertCircle, Settings, Users, Layers, BarChart3, Link2, Building2, Copy, ShieldCheck, Crown, Lock, Smartphone, CalendarDays, Megaphone, Mic, Tag, XCircle, CheckCircle2 } from 'lucide-react'
import { MembersSection, CompaniesSection } from '@/components/domain/configuracoes/TeamTab'
import { PanelHead, panelCls } from '@/components/domain/configuracoes/PanelHead'
import { OwlMark } from '@/components/ui/OwlMark'
import { PageHeader } from '@/components/ui/kit'
import { BUSINESS_UNITS, UNIT_KEYS } from '@/lib/finance/units'
import { EXPENSE_CATEGORIES } from '@/lib/finance/categories'
import { getAgencyName, DEFAULT_AGENCY_NAME, AGENCY_NAME_KEY } from '@/lib/utils/agencyName'

interface WhatsappNumber { name: string; phone: string; apikey: string }
interface AlertSettings {
  email_enabled: boolean
  email_addresses: string[]
  whatsapp_enabled: boolean
  whatsapp_numbers: WhatsappNumber[]
  frequency_hours: number
  days_ahead: number
  time_start: number
  time_end: number
  last_sent_at: string | null
}

const FREQUENCY_OPTIONS = [
  { value: 1, label: 'A cada 1 hora' },
  { value: 2, label: 'A cada 2 horas' },
  { value: 4, label: 'A cada 4 horas' },
  { value: 8, label: 'A cada 8 horas' },
  { value: 24, label: 'Uma vez por dia' },
]
const DAYS_AHEAD_OPTIONS = [
  { value: 0, label: 'Só hoje' },
  { value: 1, label: 'Hoje + amanhã' },
  { value: 2, label: 'Próximos 2 dias' },
  { value: 7, label: 'Próximos 7 dias' },
]
const HOUR_OPTIONS = Array.from({ length: 24 }, (_, i) => ({ value: i, label: `${String(i).padStart(2, '0')}:00` }))

const PIX_KEY = 'aura_pix_key'

export default function ConfiguracoesPage() {
  const [tab, setTab] = useState<'geral' | 'equipe' | 'empresas' | 'financeiro' | 'integracoes'>('geral')
  const [integrations, setIntegrations] = useState<Record<string, boolean> | null>(null)
  const [pixCopied, setPixCopied] = useState(false)

  const [pixKey, setPixKey] = useState('')
  const [agencyName, setAgencyName] = useState('')
  const [pixSaved, setPixSaved] = useState(false)
  const [clearing, setClearing] = useState(false)
  const [cleared, setCleared] = useState<number | null>(null)

  // Alertas
  const [alertSettings, setAlertSettings] = useState<AlertSettings | null>(null)
  const [alertSaving, setAlertSaving] = useState(false)
  const [alertSaved, setAlertSaved] = useState(false)
  const [alertError, setAlertError] = useState('')
  const [testing, setTesting] = useState(false)
  const [testMsg, setTestMsg] = useState('')
  const [newEmail, setNewEmail] = useState('')
  const [showWaForm, setShowWaForm] = useState(false)
  const [newWaName, setNewWaName] = useState('')
  const [newWaPhone, setNewWaPhone] = useState('')
  const [newWaKey, setNewWaKey] = useState('')

  useEffect(() => {
    setPixKey(localStorage.getItem(PIX_KEY) ?? '')
    setAgencyName(getAgencyName())
    fetch('/api/alerts/settings').then(r => r.json()).then(setAlertSettings).catch(() => {})
    fetch('/api/settings/integrations').then(r => r.json()).then(d => { if (d && !d.error) setIntegrations(d) }).catch(() => {})
  }, [])

  async function clearOverdueCharges() {
    if (!confirm('Apagar TODAS as cobranças não pagas com vencimento anterior a hoje? Esta ação não pode ser desfeita.')) return
    setClearing(true)
    const res = await fetch('/api/charges/clear-overdue', { method: 'DELETE' })
    const data = await res.json()
    setCleared(data.deleted ?? 0)
    setClearing(false)
    setTimeout(() => setCleared(null), 5000)
  }

  function savePixSettings() {
    localStorage.setItem(PIX_KEY, pixKey.trim())
    localStorage.setItem(AGENCY_NAME_KEY, agencyName.trim() || DEFAULT_AGENCY_NAME)
    setPixSaved(true)
    setTimeout(() => setPixSaved(false), 2000)
  }

  function updateAlert<K extends keyof AlertSettings>(key: K, value: AlertSettings[K]) {
    setAlertSettings(s => s ? { ...s, [key]: value } : s)
  }

  async function saveAlerts() {
    if (!alertSettings) return
    setAlertSaving(true)
    setAlertError('')
    const res = await fetch('/api/alerts/settings', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(alertSettings),
    })
    setAlertSaving(false)
    if (res.ok) { setAlertSaved(true); setTimeout(() => setAlertSaved(false), 3000) }
    else setAlertError('Erro ao salvar alertas')
  }

  async function testAlert() {
    setTesting(true)
    setTestMsg('')
    const res = await fetch('/api/alerts/test-email')
    const data = await res.json()
    setTesting(false)
    if (data.ok) {
      setTestMsg(`✅ Email enviado para ${Array.isArray(data.to) ? data.to.join(', ') : data.to}`)
    } else {
      setTestMsg(`❌ ${data.error}`)
    }
    setTimeout(() => setTestMsg(''), 15000)
  }

  function addEmail() {
    const email = newEmail.trim().toLowerCase()
    if (!email || !email.includes('@') || alertSettings?.email_addresses.includes(email)) return
    updateAlert('email_addresses', [...(alertSettings?.email_addresses ?? []), email])
    setNewEmail('')
  }

  function addWhatsapp() {
    if (!newWaName || !newWaPhone) return
    const entry: WhatsappNumber = { name: newWaName.trim(), phone: newWaPhone.replace(/\D/g, ''), apikey: '' }
    updateAlert('whatsapp_numbers', [...(alertSettings?.whatsapp_numbers ?? []), entry])
    setNewWaName(''); setNewWaPhone(''); setNewWaKey(''); setShowWaForm(false)
  }

  const show = (...tabs: (typeof tab)[]) => tab === 'geral' || tabs.includes(tab)
  const inputCls = 'w-full bg-surface-2 rounded-[12px] px-3.5 py-2.5 text-[13px] text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ink/30'

  const INTEGRATIONS = [
    { key: 'google', label: 'Google Agenda', sub: 'Reuniões sincronizadas', icon: CalendarDays },
    { key: 'meta', label: 'Meta Ads', sub: 'Tráfego e campanhas', icon: Megaphone },
    { key: 'whatsapp', label: 'WhatsApp (Whapi)', sub: 'Alertas e cobranças', icon: MessageCircle },
    { key: 'email', label: 'E-mail (Resend)', sub: 'Alertas e relatórios', icon: Mail },
    { key: 'push', label: 'Avisos no celular', sub: 'Notificações do Hub', icon: Smartphone },
    { key: 'voz', label: 'Ditado por voz', sub: 'Transcrição (Groq)', icon: Mic },
  ]

  const PUSH_LIST = [
    'Reunião 30 min, 10 min e na hora',
    'Tarefas: resumo das 9h30 e atrasadas',
    'Pipeline: lembretes 48h/24h/1h e cadência às 9h (Thomas)',
    'Posts esperando aprovação às 16h (Gustavo)',
    'Influenciadores sem resposta e véspera de postagem (Mariana)',
  ]

  const PERMS = [
    { icon: Crown, title: 'Sócios', who: 'Gustavo, Gabriel e Thomas', desc: 'Acesso total à OWL: financeiro, valores, MRR, pipeline e reserva' },
    { icon: Lock, title: 'Fogão do Meu Coração', who: 'Gustavo e Gabriel', desc: 'Perfil FDMC, trocado pelo logo no topo do menu' },
    { icon: Users, title: 'Equipe', who: 'Julia, Mariana e demais', desc: 'Tarefas, conteúdo, reuniões e clientes, sem nenhum valor. Influenciadores: todos veem e editam' },
  ]

  return (
    <div className="space-y-4">
      <PageHeader title="Configurações do Hub" subtitle="Equipe, empresas, permissões, integrações e preferências do financeiro." />

      <div className="flex gap-1 bg-surface rounded-[18px] shadow-card p-1 overflow-x-auto no-scrollbar">
        {([['geral', 'Geral', Settings], ['equipe', 'Equipe e acessos', Users], ['empresas', 'Empresas', Layers], ['financeiro', 'Financeiro', BarChart3], ['integracoes', 'Integrações', Link2]] as const).map(([key, label, Icon]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex-1 min-w-fit flex items-center justify-center gap-2 rounded-[14px] px-3 sm:px-4 py-2 sm:py-2.5 text-[12.5px] sm:text-[13px] font-semibold whitespace-nowrap transition-colors ${tab === key ? 'bg-surface-3 text-ink shadow-sm' : 'text-muted-foreground hover:text-ink'}`}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-3 md:gap-4 items-start">
        {/* Dados da agência */}
        {show('empresas', 'financeiro') && (
          <section className={panelCls}>
            <PanelHead icon={Building2} title="Dados da agência" sub="Informações usadas nas cobranças e mensagens." />
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="w-full sm:w-[150px] h-[120px] sm:h-auto rounded-[18px] bg-surface-2 flex flex-col items-center justify-center gap-2 shrink-0">
                <OwlMark size={44} />
                <span className="text-[15px] font-extrabold tracking-tight">OWL</span>
              </div>
              <div className="flex-1 min-w-0 space-y-3">
                <div>
                  <label className="block text-[12px] font-medium text-fg-2 mb-1.5">Nome da agência</label>
                  <input type="text" value={agencyName} onChange={e => setAgencyName(e.target.value)} placeholder="OWL Creative Club" className={inputCls} />
                </div>
                <div>
                  <label className="block text-[12px] font-medium text-fg-2 mb-1.5">Chave Pix (cobrança via WhatsApp)</label>
                  <div className="relative">
                    <input type="text" value={pixKey} onChange={e => setPixKey(e.target.value)} placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória" className={`${inputCls} pr-10`} />
                    {pixKey && <button onClick={() => { navigator.clipboard?.writeText(pixKey); setPixCopied(true); setTimeout(() => setPixCopied(false), 1500) }} aria-label="Copiar chave" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-3 hover:text-ink">{pixCopied ? <Check size={15} /> : <Copy size={15} />}</button>}
                  </div>
                </div>
                <button onClick={savePixSettings} className={`inline-flex items-center gap-1.5 h-9 px-4 rounded-full text-[13px] font-semibold ${pixSaved ? 'bg-success/12 text-success' : 'bg-ink text-on-ink hover:bg-ink-hover'}`}>
                  {pixSaved ? <><Check size={13} /> Salvo</> : 'Salvar'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Empresas / frentes */}
        {show('empresas') && (
          <section className={panelCls}>
            <PanelHead icon={Layers} title="Empresas (unidades de negócio)" sub="Frentes que separam a visão do Financeiro." />
            <div className="space-y-1.5">
              {([{ key: 'owl', label: 'OWL Creative Club', hint: 'visão geral, soma todas as frentes', color: 'var(--ink)', main: true }, ...UNIT_KEYS.map(u => ({ key: u, label: BUSINESS_UNITS[u].label, hint: BUSINESS_UNITS[u].hint, color: BUSINESS_UNITS[u].color, main: false }))]).map(u => (
                <div key={u.key} className="flex items-center gap-3 rounded-[14px] bg-surface-2 px-3 py-2.5">
                  <span className="w-8 h-8 rounded-[10px] bg-surface flex items-center justify-center shrink-0"><OwlMark size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] font-semibold flex items-center gap-2">{u.label}{u.main && <span className="text-[10.5px] font-semibold px-2 py-[1px] rounded-full bg-ink/10 text-ink">Principal</span>}</p>
                    <p className="text-[11px] text-muted-foreground truncate">{u.hint}</p>
                  </div>
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: u.color }} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Equipe */}
        {show('equipe') && <MembersSection />}

        {/* Permissões */}
        {show('equipe') && (
          <section className={panelCls}>
            <PanelHead icon={ShieldCheck} title="Permissões de acesso" sub="O que cada perfil pode ver no Hub." />
            <div className="space-y-2">
              {PERMS.map(p => (
                <div key={p.title} className="flex items-start gap-3 rounded-[14px] bg-surface-2 px-3 py-3">
                  <span className="w-9 h-9 rounded-[10px] bg-surface flex items-center justify-center text-fg-2 shrink-0"><p.icon size={16} /></span>
                  <div className="min-w-0">
                    <p className="text-[13px] font-semibold">{p.title} <span className="font-normal text-muted-foreground">· {p.who}</span></p>
                    <p className="text-[11.5px] text-muted-foreground mt-0.5">{p.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Notificações */}
        {show('equipe', 'integracoes') && (
          <section className={panelCls}>
            <PanelHead icon={Bell} title="Notificações" sub="Avisos automáticos que o Hub manda no celular." />
            <div className="divide-y divide-line">
              {PUSH_LIST.map(t => (
                <div key={t} className="flex items-center justify-between gap-3 py-2.5 text-[12.5px]">
                  <span>{t}</span>
                  <CheckCircle2 size={16} className="text-success shrink-0" />
                </div>
              ))}
            </div>
            <p className="text-[11px] text-muted-foreground mt-3">Cada pessoa liga os avisos no próprio aparelho, pelo botão de notificações no menu.</p>
          </section>
        )}

        {/* Categorias */}
        {show('financeiro') && (
          <section className={panelCls}>
            <PanelHead icon={Tag} title="Categorias financeiras" sub="Categorias usadas nas despesas. Pró-labore, aplicação e reinvestimento ficam fora do lucro." />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(EXPENSE_CATEGORIES).map(([k, c]) => (
                <div key={k} className="flex items-center gap-2 rounded-[12px] bg-surface-2 px-3 py-2.5 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                  <span className="text-[12px] font-medium truncate" title={c.label}>{c.label.replace(/ \(.*\)$/, '')}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Integrações */}
        {show('integracoes') && (
          <section className={panelCls}>
            <PanelHead icon={Link2} title="Integrações" sub="Ferramentas conectadas ao Hub." />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {INTEGRATIONS.map(it => {
                const on = integrations?.[it.key]
                return (
                  <div key={it.key} className="flex items-center gap-3 rounded-[14px] bg-surface-2 px-3 py-2.5 min-w-0">
                    <span className="w-9 h-9 rounded-[10px] bg-surface flex items-center justify-center text-fg-2 shrink-0"><it.icon size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[12.5px] font-semibold truncate">{it.label}</p>
                      {integrations === null ? <p className="text-[11px] text-muted-foreground">{it.sub}</p> : on
                        ? <p className="text-[11px] text-success flex items-center gap-1"><CheckCircle2 size={11} /> Conectado</p>
                        : <p className="text-[11px] text-muted-foreground flex items-center gap-1"><XCircle size={11} /> Não configurado</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

      {/* Alertas */}
        {show('integracoes') && alertSettings && (
        <section className={`${panelCls} space-y-4`}>
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <PanelHead icon={Mail} title="Alertas por e-mail e WhatsApp" sub="Resumo diário de tarefas às 9h e às 21h." />
            <div className="flex items-center gap-2">
              {testMsg && (
                <span className={`text-xs px-2 py-1 rounded-lg max-w-xs truncate ${testMsg.startsWith('✅') ? 'text-green-400 bg-green-400/10' : 'text-red-400 bg-red-400/10'}`} title={testMsg}>
                  {testMsg}
                </span>
              )}
              <button onClick={testAlert} disabled={testing} className="flex items-center gap-1.5 text-xs border border-line px-2.5 py-1.5 rounded-lg hover:bg-surface-2 transition-colors disabled:opacity-50">
                <Send size={11} /> {testing ? 'Enviando...' : 'Testar'}
              </button>
              <button onClick={saveAlerts} disabled={alertSaving} className="flex items-center gap-1.5 text-xs bg-ink hover:bg-ink-hover text-on-ink px-2.5 py-1.5 rounded-lg transition-colors disabled:opacity-50">
                {alertSaved ? <Check size={11} /> : <Save size={11} />}
                {alertSaving ? 'Salvando...' : alertSaved ? 'Salvo!' : 'Salvar'}
              </button>
            </div>
          </div>

          {alertError && (
            <div className="flex items-center gap-2 text-xs text-red-400 bg-red-400/10 border border-red-400/20 rounded-lg px-3 py-2">
              <AlertCircle size={12} /> {alertError}
            </div>
          )}

          {/* Horários fixos */}
          <div className="bg-surface-2/70 rounded-xl px-4 py-3 space-y-1.5">
            <p className="text-xs text-muted-foreground mb-2">Alertas automáticos diários (horário de Brasília)</p>
            <div className="flex items-center gap-2">
              <span className="text-base">☀️</span>
              <span className="text-sm font-medium">9h da manhã</span>
              <span className="text-xs text-muted-foreground">— tarefas atrasadas + vencendo hoje</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-base">🌙</span>
              <span className="text-sm font-medium">21h da noite</span>
              <span className="text-xs text-muted-foreground">— o que vence amanhã</span>
            </div>
          </div>

          {/* Email */}
          <div className="border-t border-line pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Mail size={13} className="text-ink" />
                <span className="text-sm font-medium">Email</span>
              </div>
              <button onClick={() => updateAlert('email_enabled', !alertSettings.email_enabled)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${alertSettings.email_enabled ? 'bg-ink' : 'bg-surface-3'}`}>
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${alertSettings.email_enabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </button>
            </div>
            {alertSettings.email_enabled && (
              <div className="space-y-2 pl-5">
                {alertSettings.email_addresses.map(email => (
                  <div key={email} className="flex items-center justify-between bg-surface-2/70 rounded-xl px-3 py-2">
                    <span className="text-sm">{email}</span>
                    <button onClick={() => updateAlert('email_addresses', alertSettings.email_addresses.filter(e => e !== email))} className="text-muted-foreground hover:text-red-400 transition-colors"><Trash2 size={12} /></button>
                  </div>
                ))}
                <div className="flex gap-2">
                  <input type="email" placeholder="email@exemplo.com" value={newEmail} onChange={e => setNewEmail(e.target.value)}
                    onKeyDown={e => e.key === 'Enter' && addEmail()}
                    className="flex-1 bg-surface-2 rounded-[12px] px-3 py-2 text-sm focus:outline-none focus:border-ink placeholder:text-muted-foreground" />
                  <button onClick={addEmail} className="px-3 py-2 bg-ink/20 text-ink border border-ink/30 rounded-lg hover:bg-ink/30 transition-colors"><Plus size={13} /></button>
                </div>
                <p className="text-[11px] text-muted-foreground">Requer <code className="bg-surface px-1 rounded">RESEND_API_KEY</code> no .env.local e no Vercel. Crie sua conta grátis em <strong>resend.com</strong></p>
              </div>
            )}
          </div>

          {/* WhatsApp */}
          <div className="border-t border-line pt-4 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <MessageCircle size={13} className="text-ink" />
                <span className="text-sm font-medium">WhatsApp</span>
                <span className="text-[11px] bg-ink/20 text-ink px-1.5 py-0.5 rounded-full">via Whapi.cloud · grátis</span>
              </div>
              <button onClick={() => updateAlert('whatsapp_enabled', !alertSettings.whatsapp_enabled)}
                className={`relative inline-flex h-5 w-9 items-center rounded-full transition-colors ${alertSettings.whatsapp_enabled ? 'bg-ink' : 'bg-surface-3'}`}>
                <span className={`inline-block h-3.5 w-3.5 transform rounded-full bg-white transition-transform ${alertSettings.whatsapp_enabled ? 'translate-x-4' : 'translate-x-0.5'}`} />
              </button>
            </div>
            {alertSettings.whatsapp_enabled && (
              <div className="space-y-3 pl-5">
                {/* Instrução Whapi */}
                <div className="bg-canvas border border-ink/20 rounded-lg px-3 py-3 space-y-1">
                  <p className="text-xs font-medium text-ink">Como funciona:</p>
                  <p className="text-xs text-muted-foreground">Mensagens enviadas pelo WhatsApp conectado à sua conta Whapi.cloud. Requer <code className="bg-surface px-1 rounded">WHAPI_TOKEN</code> configurado no Vercel.</p>
                </div>
                {alertSettings.whatsapp_numbers.map((n, i) => (
                  <div key={i} className="flex items-center justify-between bg-surface-2/70 rounded-xl px-3 py-2">
                    <div>
                      <p className="text-sm">{n.name}</p>
                      <p className="text-xs text-muted-foreground">+{n.phone}</p>
                    </div>
                    <button onClick={() => updateAlert('whatsapp_numbers', alertSettings.whatsapp_numbers.filter((_, idx) => idx !== i))} className="text-muted-foreground hover:text-red-400 transition-colors"><Trash2 size={12} /></button>
                  </div>
                ))}
                {!showWaForm ? (
                  <button onClick={() => setShowWaForm(true)} className="flex items-center gap-1.5 text-xs text-ink border border-ink/30 px-3 py-1.5 rounded-lg hover:bg-ink/10 transition-colors">
                    <Plus size={11} /> Adicionar número
                  </button>
                ) : (
                  <div className="space-y-2 bg-surface-2/70 rounded-xl p-3">
                    <input placeholder="Nome (ex: Gustavo)" value={newWaName} onChange={e => setNewWaName(e.target.value)}
                      className="w-full bg-surface border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink placeholder:text-muted-foreground" />
                    <input placeholder="Número com DDD (ex: 11999999999)" value={newWaPhone} onChange={e => setNewWaPhone(e.target.value)}
                      className="w-full bg-surface border border-line rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-ink placeholder:text-muted-foreground" />
                    <div className="flex gap-2">
                      <button onClick={() => { setShowWaForm(false); setNewWaName(''); setNewWaPhone(''); setNewWaKey('') }}
                        className="flex-1 text-xs border border-line px-3 py-1.5 rounded-lg hover:bg-surface transition-colors">Cancelar</button>
                      <button onClick={addWhatsapp} disabled={!newWaName || !newWaPhone}
                        className="flex-1 text-xs bg-ink hover:bg-ink-hover text-on-ink px-3 py-1.5 rounded-lg transition-colors disabled:opacity-40">Adicionar</button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {alertSettings.last_sent_at && (
            <p className="text-xs text-muted-foreground border-t border-line pt-3">
              Último alerta enviado: {new Date(alertSettings.last_sent_at).toLocaleString('pt-BR', { timeZone: 'America/Sao_Paulo' })}
            </p>
          )}
        </section>
      )}

        {show('empresas') && <CompaniesSection />}

        {/* Limpeza de dados */}
        {show('financeiro') && (
          <section className={panelCls}>
            <PanelHead icon={AlertTriangle} title="Limpeza de dados" sub="Apaga cobranças não pagas com vencimento no passado (clientes que já existiam antes do Hub)." />
            <div className="flex items-center gap-3 flex-wrap">
              <button onClick={clearOverdueCharges} disabled={clearing}
                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-danger/10 text-danger text-[13px] font-semibold hover:bg-danger/15 disabled:opacity-50">
                <Trash2 size={13} /> {clearing ? 'Apagando...' : 'Apagar cobranças retroativas'}
              </button>
              {cleared !== null && <span className="text-[12px] text-success flex items-center gap-1"><Check size={12} /> {cleared} cobranças apagadas</span>}
            </div>
          </section>
        )}
      </div>
    </div>
  )
}
