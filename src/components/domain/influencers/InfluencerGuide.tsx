'use client'

import { useState } from 'react'
import { BookOpen, ChevronLeft, ChevronRight, Clock, Users, Megaphone, Contact, ShieldCheck } from 'lucide-react'
import { BigModal, bigSubmitCls } from '@/components/ui/BigModal'
import { STAGES, RULES, PROCESS_OWNER } from '@/lib/influencers/activations'

// Passo a passo simples do processo de influenciadores: uma tela por etapa.
// Tela 0 = o básico; 1..7 = etapas; 8 = regras de ouro.
export function InfluencerGuide({ start = 0, onClose }: { start?: number; onClose: () => void }) {
  const [i, setI] = useState(start)
  const last = STAGES.length + 1
  const stage = i >= 1 && i <= STAGES.length ? STAGES[i - 1] : null

  return (
    <BigModal icon={BookOpen} title="Como funciona" subtitle="Influenciadores na OWL, do pedido ao resultado" width={720} onClose={onClose}
      footer={<>
        {i > 0 && <button type="button" onClick={() => setI(i - 1)} className="h-11 px-5 rounded-full bg-surface-2 hover:bg-surface-3 text-body font-semibold inline-flex items-center gap-2"><ChevronLeft size={16} /> Voltar</button>}
        {i < last
          ? <button type="button" onClick={() => setI(i + 1)} className={bigSubmitCls}>Próximo <ChevronRight size={16} /></button>
          : <button type="button" onClick={onClose} className={bigSubmitCls}>Entendi</button>}
      </>}>
      {/* trilha das etapas */}
      <div className="flex items-center gap-1 mb-6">
        {Array.from({ length: last + 1 }, (_, k) => (
          <button key={k} type="button" onClick={() => setI(k)} aria-label={`Ir para a tela ${k + 1}`}
            className="h-1.5 flex-1 rounded-full transition-colors"
            style={{ background: k <= i ? (k >= 1 && k <= STAGES.length ? STAGES[k - 1].color : 'var(--ink)') : 'var(--surface-3)' }} />
        ))}
      </div>

      {i === 0 && (
        <div className="space-y-4">
          <p className="text-title font-bold">O básico em 30 segundos</p>
          <div className="grid gap-3">
            <Card icon={Megaphone} title="Ativação = uma ação para um cliente">
              Ex.: “influenciadores do Stadium em janeiro”. Toda ativação passa pelas mesmas <b>7 etapas</b>, e cada etapa tem um dono.
            </Card>
            <Card icon={Contact} title="Contato = um influenciador">
              Fica na aba <b>Contatos</b>, com @, nicho, valor e em que pé está a conversa. Um contato pode entrar numa ativação.
            </Card>
            <Card icon={Users} title="Quem faz o quê">
              Abra <b>Minha visão</b> para ver só o que é seu hoje. A <b>Visão geral</b> mostra todas as ativações por etapa.
            </Card>
          </div>
          <p className="text-caption text-muted-foreground">Quem cuida do processo todo: {PROCESS_OWNER}.</p>
        </div>
      )}

      {stage && (
        <div className="space-y-5">
          <div className="flex items-start gap-4">
            <span className="w-14 h-14 rounded-full flex items-center justify-center text-title font-extrabold shrink-0" style={{ background: `color-mix(in srgb, ${stage.color} 18%, transparent)`, color: stage.color }}>{stage.n}</span>
            <div className="min-w-0">
              <p className="text-caption text-muted-foreground">Etapa {stage.n} de {STAGES.length}</p>
              <p className="text-title font-bold leading-tight">{stage.label}</p>
            </div>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="rounded-[14px] bg-surface shadow-card p-4">
              <p className="text-caption text-muted-foreground flex items-center gap-2"><Users size={14} /> Quem faz</p>
              <p className="text-body font-semibold mt-1">{stage.owner}{stage.alt ? ` (ou ${stage.alt})` : ''}{stage.support ? `, com apoio da ${stage.support}` : ''}</p>
              <p className="text-caption text-muted-foreground">{stage.area}</p>
            </div>
            <div className="rounded-[14px] bg-surface shadow-card p-4">
              <p className="text-caption text-muted-foreground flex items-center gap-2"><Clock size={14} /> Prazo</p>
              <p className="text-body font-semibold mt-1">{stage.days} {stage.days === 1 ? 'dia' : 'dias'}</p>
              <p className="text-caption text-muted-foreground">Passou disso, a ativação fica vermelha.</p>
            </div>
          </div>
          <div>
            <p className="text-body font-semibold mb-2">O que fazer</p>
            <ol className="space-y-2">
              {stage.todo.map((t, k) => (
                <li key={k} className="flex gap-3 text-body">
                  <span className="w-6 h-6 rounded-full bg-surface-2 flex items-center justify-center text-caption font-semibold shrink-0">{k + 1}</span>
                  <span className="pt-0.5">{t}</span>
                </li>
              ))}
            </ol>
          </div>
          <p className="text-caption text-muted-foreground">
            {stage.message ? 'Tem mensagem pronta para copiar em “Mensagens-padrão”. ' : ''}
            Terminou? Abra a ativação e clique para passar para a próxima etapa.
          </p>
        </div>
      )}

      {i === last && (
        <div className="space-y-4">
          <p className="text-title font-bold">Regras de ouro</p>
          <ul className="space-y-3">
            {RULES.map((r, k) => (
              <li key={k} className="flex gap-3 rounded-[14px] bg-surface shadow-card p-4 text-body">
                <ShieldCheck size={18} className="text-success shrink-0 mt-0.5" />{r}
              </li>
            ))}
          </ul>
        </div>
      )}
    </BigModal>
  )
}

function Card({ icon: Icon, title, children }: { icon: typeof BookOpen; title: string; children: React.ReactNode }) {
  return (
    <div className="flex gap-4 rounded-[14px] bg-surface shadow-card p-4">
      <span className="w-10 h-10 rounded-full bg-surface-2 flex items-center justify-center shrink-0"><Icon size={18} /></span>
      <div className="min-w-0">
        <p className="text-body font-semibold">{title}</p>
        <p className="text-body text-fg-2">{children}</p>
      </div>
    </div>
  )
}

// Faixa fina com as 7 etapas: clicar abre o passo a passo naquela etapa.
export function InfluencerSteps({ onOpen }: { onOpen: (screen: number) => void }) {
  return (
    <div className="flex items-center gap-2 mb-4 shrink-0 overflow-x-auto" style={{ scrollbarWidth: 'none' }}>
      <button type="button" onClick={() => onOpen(0)}
        className="h-9 px-4 rounded-full bg-ink text-on-ink text-caption font-semibold inline-flex items-center gap-2 shrink-0">
        <BookOpen size={14} /> Como funciona
      </button>
      {STAGES.map((s, k) => (
        <button key={s.n} type="button" onClick={() => onOpen(s.n)} title={`${s.label} · ${s.owner}`}
          className="h-9 pl-2 pr-3 rounded-full bg-surface shadow-card hover:bg-surface-2 text-caption inline-flex items-center gap-2 shrink-0">
          <span className="w-5 h-5 rounded-full flex items-center justify-center font-bold" style={{ background: `color-mix(in srgb, ${s.color} 20%, transparent)`, color: s.color }}>{s.n}</span>
          <span className="font-medium">{s.short}</span>
          <span className="text-muted-foreground">{s.owner}</span>
          {k < STAGES.length - 1 && <ChevronRight size={12} className="text-fg-3 -mr-1" />}
        </button>
      ))}
    </div>
  )
}
