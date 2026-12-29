'use client'

import { useEffect, useState } from 'react'
import { Check, Bell, Mail, MessageCircle, Settings, Users, Layers, BarChart3, Link2, Building2, Copy, ShieldCheck, Crown, Lock, Smartphone, CalendarDays, Megaphone, Mic, Tag, XCircle, CheckCircle2, Camera, RotateCcw } from 'lucide-react'
import { MembersSection, CompaniesSection, PhotoButton } from '@/components/domain/configuracoes/TeamTab'
import { SettingsSwitch } from '@/components/domain/configuracoes/SettingsSwitch'
import { PanelHead, panelCls } from '@/components/domain/configuracoes/PanelHead'
import { OwlMark } from '@/components/ui/OwlMark'
import { AgencyLogo, setAgencyLogoCache, useAgencyLogo } from '@/components/ui/AgencyLogo'
import { PageHeader } from '@/components/ui/kit'
import { BUSINESS_UNITS, UNIT_KEYS } from '@/lib/finance/units'
import { EXPENSE_CATEGORIES } from '@/lib/finance/categories'
import { getAgencyName, DEFAULT_AGENCY_NAME, AGENCY_NAME_KEY } from '@/lib/utils/agencyName'

const PIX_KEY = 'aura_pix_key'

export default function ConfiguracoesPage() {
  const [tab, setTab] = useState<'geral' | 'equipe' | 'empresas' | 'financeiro' | 'integracoes'>('geral')
  const [integrations, setIntegrations] = useState<Record<string, boolean> | null>(null)
  const [pixCopied, setPixCopied] = useState(false)
  const [pixKey, setPixKey] = useState('')
  const [agencyName, setAgencyName] = useState('')
  const [pixSaved, setPixSaved] = useState(false)
  const [logoError, setLogoError] = useState('')
  const logo = useAgencyLogo()

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPixKey(localStorage.getItem(PIX_KEY) ?? '')
    setAgencyName(getAgencyName())
    fetch('/api/settings/integrations').then(r => r.json()).then(d => { if (d && !d.error) setIntegrations(d) }).catch(() => {})
  }, [])

  function savePixSettings() {
    localStorage.setItem(PIX_KEY, pixKey.trim())
    localStorage.setItem(AGENCY_NAME_KEY, agencyName.trim() || DEFAULT_AGENCY_NAME)
    setPixSaved(true)
    setTimeout(() => setPixSaved(false), 2000)
  }

  async function saveLogo(url: string | null) {
    setLogoError('')
    const res = await fetch('/api/settings/agency', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ logo_url: url }) })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) { setLogoError(d.error ?? 'Não consegui salvar o logo.'); return }
    setAgencyLogoCache(d.logo_url ?? null)
  }

  const show = (...tabs: (typeof tab)[]) => tab === 'geral' || tabs.includes(tab)
  const inputCls = 'w-full bg-surface-2 rounded-[12px] px-4 py-3 text-body text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-1 focus:ring-ink/30'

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
      <SettingsSwitch active="hub" />

      <div className="flex gap-1 bg-surface rounded-[18px] shadow-card p-1 overflow-x-auto no-scrollbar">
        {([['geral', 'Geral', Settings], ['equipe', 'Equipe e acessos', Users], ['empresas', 'Empresas', Layers], ['financeiro', 'Financeiro', BarChart3], ['integracoes', 'Integrações', Link2]] as const).map(([key, label, Icon]) => (
          <button key={key} onClick={() => setTab(key)}
            className={`flex-1 min-w-fit flex items-center justify-center gap-2 rounded-[14px] px-3 sm:px-4 py-2 sm:py-3 text-caption sm:text-body font-semibold whitespace-nowrap transition-colors ${tab === key ? 'bg-surface-3 text-ink shadow-sm' : 'text-muted-foreground hover:text-ink'}`}>
            <Icon size={15} /> {label}
          </button>
        ))}
      </div>

      <div className="grid lg:grid-cols-2 gap-3 md:gap-4 items-start">
        <div className="space-y-3 md:space-y-4 min-w-0">
        {/* Dados da agência */}
        {show('empresas', 'financeiro') && (
          <section className={panelCls}>
            <PanelHead icon={Building2} title="Dados da agência" sub="Logo, nome e chave Pix usados no Hub e nas cobranças." />
            <div className="flex flex-col sm:flex-row gap-4">
              <div className="w-full sm:w-[150px] shrink-0 flex flex-col items-center gap-2">
                <div className="w-full h-[120px] rounded-[18px] bg-surface-2 flex items-center justify-center">
                  <AgencyLogo size={64} />
                </div>
                <PhotoButton kind="logo" onUploaded={url => saveLogo(url)} className="w-full inline-flex items-center justify-center gap-2 h-8 rounded-full bg-surface-2 hover:bg-surface-3 text-caption font-semibold">
                  <Camera size={13} /> Trocar logo
                </PhotoButton>
                {logo && <button onClick={() => saveLogo(null)} className="inline-flex items-center gap-1 text-caption text-muted-foreground hover:text-ink"><RotateCcw size={11} /> Voltar à coruja</button>}
                {logoError && <p className="text-caption text-danger text-center">{logoError}</p>}
              </div>
              <div className="flex-1 min-w-0 space-y-3">
                <div>
                  <label className="block text-caption font-medium text-fg-2 mb-2">Nome da agência</label>
                  <input type="text" value={agencyName} onChange={e => setAgencyName(e.target.value)} placeholder="OWL Creative Club" className={inputCls} />
                </div>
                <div>
                  <label className="block text-caption font-medium text-fg-2 mb-2">Chave Pix (cobrança via WhatsApp)</label>
                  <div className="relative">
                    <input type="text" value={pixKey} onChange={e => setPixKey(e.target.value)} placeholder="CPF, CNPJ, e-mail, telefone ou chave aleatória" className={`${inputCls} pr-10`} />
                    {pixKey && <button onClick={() => { navigator.clipboard?.writeText(pixKey); setPixCopied(true); setTimeout(() => setPixCopied(false), 1500) }} aria-label="Copiar chave" className="absolute right-2.5 top-1/2 -translate-y-1/2 text-fg-3 hover:text-ink">{pixCopied ? <Check size={15} /> : <Copy size={15} />}</button>}
                  </div>
                </div>
                <button onClick={savePixSettings} className={`inline-flex items-center gap-2 h-9 px-4 rounded-full text-body font-semibold ${pixSaved ? 'bg-success/12 text-success' : 'bg-ink text-on-ink hover:bg-ink-hover'}`}>
                  {pixSaved ? <><Check size={13} /> Salvo</> : 'Salvar'}
                </button>
              </div>
            </div>
          </section>
        )}

        {/* Equipe */}
        {show('equipe') && <MembersSection />}

        {/* Categorias */}
        {show('financeiro') && (
          <section className={panelCls}>
            <PanelHead icon={Tag} title="Categorias financeiras" sub="Categorias usadas nas despesas. Pró-labore, aplicação e reinvestimento ficam fora do lucro." />
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {Object.entries(EXPENSE_CATEGORIES).map(([k, c]) => (
                <div key={k} className="flex items-center gap-2 rounded-[12px] bg-surface-2 px-3 py-3 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: c.color }} />
                  <span className="text-caption font-medium truncate" title={c.label}>{c.label.replace(/ \(.*\)$/, '')}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        </div>
        <div className="space-y-3 md:space-y-4 min-w-0">
        {/* Empresas / frentes */}
        {show('empresas') && (
          <section className={panelCls}>
            <PanelHead icon={Layers} title="Empresas (unidades de negócio)" sub="Frentes que separam a visão do Financeiro." />
            <div className="space-y-2">
              {([{ key: 'owl', label: 'OWL Creative Club', hint: 'visão geral, soma todas as frentes', color: 'var(--ink)', main: true }, ...UNIT_KEYS.map(u => ({ key: u, label: BUSINESS_UNITS[u].label, hint: BUSINESS_UNITS[u].hint, color: BUSINESS_UNITS[u].color, main: false }))]).map(u => (
                <div key={u.key} className="flex items-center gap-3 rounded-[14px] bg-surface-2 px-3 py-3">
                  <span className="w-8 h-8 rounded-[10px] bg-surface flex items-center justify-center shrink-0"><OwlMark size={18} /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-body font-semibold flex items-center gap-2">{u.label}{u.main && <span className="text-caption font-semibold px-2 py-[1px] rounded-full bg-ink/10 text-ink">Principal</span>}</p>
                    <p className="text-caption text-muted-foreground truncate">{u.hint}</p>
                  </div>
                  <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ background: u.color }} />
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Permissões */}
        {show('equipe') && (
          <section className={panelCls}>
            <PanelHead icon={ShieldCheck} title="Permissões de acesso" sub="O que cada perfil pode ver no Hub." />
            <div className="space-y-2">
              {PERMS.map(p => (
                <div key={p.title} className="flex items-start gap-3 rounded-[14px] bg-surface-2 px-3 py-3">
                  <span className="w-9 h-9 rounded-[10px] bg-surface flex items-center justify-center text-fg-2 shrink-0"><p.icon size={16} /></span>
                  <div className="min-w-0">
                    <p className="text-body font-semibold">{p.title} <span className="font-normal text-muted-foreground">· {p.who}</span></p>
                    <p className="text-caption text-muted-foreground mt-1">{p.desc}</p>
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
                <div key={t} className="flex items-center justify-between gap-3 py-3 text-caption">
                  <span>{t}</span>
                  <CheckCircle2 size={16} className="text-success shrink-0" />
                </div>
              ))}
            </div>
            <p className="text-caption text-muted-foreground mt-3">Cada pessoa liga os avisos no próprio aparelho, pelo botão de notificações no menu.</p>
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
                  <div key={it.key} className="flex items-center gap-3 rounded-[14px] bg-surface-2 px-3 py-3 min-w-0">
                    <span className="w-9 h-9 rounded-[10px] bg-surface flex items-center justify-center text-fg-2 shrink-0"><it.icon size={16} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="text-caption font-semibold truncate">{it.label}</p>
                      {integrations === null ? <p className="text-caption text-muted-foreground">{it.sub}</p> : on
                        ? <p className="text-caption text-success flex items-center gap-1"><CheckCircle2 size={11} /> Conectado</p>
                        : <p className="text-caption text-muted-foreground flex items-center gap-1"><XCircle size={11} /> Não configurado</p>}
                    </div>
                  </div>
                )
              })}
            </div>
          </section>
        )}

        {show('empresas') && <CompaniesSection />}
        </div>
      </div>
    </div>
  )
}
