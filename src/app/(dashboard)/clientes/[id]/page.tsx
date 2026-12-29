'use client'

import { ContractBadge } from '@/components/domain/ContractBadge'
import { effectiveContractEnd } from '@/lib/contracts'
import { useEffect, useState, useCallback, useRef } from 'react'
import { useParams, useRouter, useSearchParams } from 'next/navigation'
import { formatBRL, formatDate } from '@/lib/utils/format'
import { getAgencyName } from '@/lib/utils/agencyName'
import { useRole } from '@/lib/hooks/useRole'
import { isFinanceRestricted } from '@/lib/roles'
import { createClient } from '@/lib/supabase/client'
import {
  ArrowLeft, Edit2, Check, X, Plus, CheckCircle, XCircle,
  Mail, Phone, Calendar, FileText, TrendingUp, DollarSign, AlertCircle,
  MessageCircle, Copy, Trash2, Clock, Upload, Download, File,
  Eye, Folder, ChevronLeft, Sparkles, Loader2, Home, ClipboardList, Layers, CheckCircle2, Wallet, BarChart3, FolderOpen, BookOpen, History as HistoryIcon
} from 'lucide-react'
import { ClientOverview } from '@/components/domain/clientes/ClientOverview'
import { btnPrimary, btnIcon } from '@/components/ui/kit'
import { DiagnosticoTab } from '@/components/domain/onboarding/DiagnosticoTab'
import type { Client, Service, ClientStatusHistory, Charge, Task } from '@/lib/supabase/types'
import { MoneyInput } from '@/components/ui/MoneyInput'
import { ClientAvatar } from '@/components/domain/ClientAvatar'
import { uploadImage } from '@/lib/utils/uploadImage'
import { HubSelect } from '@/components/ui/HubSelect'

interface EditorialLine {
  id: string
  client_id: string
  pdf_name: string
  pdf_path: string
  valid_from: string
  valid_until: string
  notified_30: boolean
  notified_15: boolean
  notified_5: boolean
  created_at: string
}

interface WeeklyReport {
  id: string
  week_start: string
  week_end: string
  summary: string
  data: {
    atual: { tarefas_concluidas: number; tarefas_atrasadas: number; conteudos_publicados: number; conteudos_atrasados: number; conteudos_publicados_mes?: number; meta_conteudo_mes?: number }
    anterior: { tarefas_concluidas: number; tarefas_atrasadas: number }
  }
}

type FullClient = Client & { services: Service[]; status_history: ClientStatusHistory[] }

const statusLabel: Record<string, string> = { ativo: 'Ativo', pausado: 'Pausado', encerrado: 'Encerrado' }
const statusBadge: Record<string, string> = {
  ativo: 'text-success bg-success/10',
  pausado: 'text-warning bg-warning/10',
  encerrado: 'text-muted-foreground bg-surface-3',
}
const recurrenceLabel: Record<string, string> = { mensal: 'Mensal', trimestral: 'Trimestral', anual: 'Anual', 'único': 'Único' }
const chargeStatusStyle: Record<string, string> = {
  pago: 'text-success bg-success/10',
  pendente: 'text-muted-foreground bg-surface-3',
  atrasado: 'text-danger bg-danger/10',
  encerrado: 'text-muted-foreground/40 bg-surface-3',
}
const chargeStatusLabel: Record<string, string> = { pago: 'Pago', pendente: 'Pendente', atrasado: 'Atrasado', encerrado: 'Encerrado' }

export default function ClientProfilePage() {
  const { id } = useParams<{ id: string }>()
  const router = useRouter()
  const searchParams = useSearchParams()
  const isJulia = isFinanceRestricted(useRole())

  const [client, setClient] = useState<FullClient | null>(null)
  const [charges, setCharges] = useState<Charge[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState(false)
  const [form, setForm] = useState<Partial<Client>>({})
  const [saving, setSaving] = useState(false)
  const [showNewService, setShowNewService] = useState(false)
  const [savingService, setSavingService] = useState(false)
  const [serviceError, setServiceError] = useState('')
  const [newService, setNewService] = useState({ name: '', type: 'recorrente', amount: '', recurrence: 'mensal', started_at: new Date().toISOString().split('T')[0], first_charge_date: '' })
  const [editingService, setEditingService] = useState<string | null>(null)
  const [editServiceForm, setEditServiceForm] = useState({ name: '', amount: '', recurrence: 'mensal', contract_end: '', effective_date: new Date().toISOString().split('T')[0], first_charge_date: '', update_pending: true })
  const [savingEditService, setSavingEditService] = useState(false)
  const [activeTab, setActiveTab] = useState<'visao' | 'servicos' | 'financeiro' | 'tarefas' | 'documentos' | 'historico' | 'editorial' | 'relatorios' | 'diagnostico'>('visao')
  const [weeklyReports, setWeeklyReports] = useState<WeeklyReport[]>([])
  const [loadingReports, setLoadingReports] = useState(false)
  type FileEntry = { name: string; metadata?: { size?: number } }
  type FilesGrouped = { contratos: FileEntry[]; 'identidade-visual': FileEntry[]; financeiro: FileEntry[]; outros: FileEntry[] }
  type FolderKey = 'contratos' | 'identidade-visual' | 'financeiro' | 'outros'
  const FOLDERS: { key: FolderKey; label: string; color: string; required: string[] }[] = [
    { key: 'contratos', label: 'Contratos', color: 'var(--ink)', required: ['Contrato assinado'] },
    { key: 'identidade-visual', label: 'Identidade Visual', color: '#fbbf24', required: ['Manual de marca','Logo vetor (AI/EPS/SVG)','Logo PNG','Logo JPG','Logo colorida','Logo preto e branco','Logo negativa','Logo monocromática','Logo horizontal','Logo vertical','Símbolo isolado','Paleta de cores (hex/RGB/CMYK)','Tipografia'] },
    { key: 'financeiro', label: 'Financeiro', color: '#4ade80', required: ['Notas fiscais emitidas','Comprovantes de pagamento','Relatórios de performance enviados'] },
    { key: 'outros', label: 'Outros', color: '#60a5fa', required: [] },
  ]
  const [files, setFiles] = useState<FilesGrouped>({ contratos: [], 'identidade-visual': [], financeiro: [], outros: [] })
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState('')
  const [pendingFolder, setPendingFolder] = useState<FolderKey>('contratos')
  const [pendingFile, setPendingFile] = useState<File | null>(null)
  const [openFolder, setOpenFolder] = useState<FolderKey | null>(null)
  const [pendingSlot, setPendingSlot] = useState<string | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [whatsAppCharge, setWhatsAppCharge] = useState<(Charge & { status: string }) | null>(null)
  const [showDelete, setShowDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const [editorial, setEditorial] = useState<EditorialLine | null>(null)
  const [editorialLoading, setEditorialLoading] = useState(false)
  const [editorialUploading, setEditorialUploading] = useState(false)
  const [editorialError, setEditorialError] = useState('')
  const [editorialPdfUrl, setEditorialPdfUrl] = useState<string | null>(null)
  const editorialInputRef = useRef<HTMLInputElement>(null)


  const load = useCallback(async () => {
    setLoading(true)
    const [clientRes, chargesRes, tasksRes] = await Promise.all([
      fetch(`/api/clients/${id}`).then(r => r.json()),
      fetch(`/api/charges?client_id=${id}`).then(r => r.json()),
      fetch(`/api/tasks?client_id=${id}`).then(r => r.json()).catch(() => []),
    ])
    setClient(clientRes)
    setForm(clientRes)
    setCharges(Array.isArray(chargesRes) ? chargesRes : [])
    setTasks(Array.isArray(tasksRes) ? tasksRes : [])
    setLoading(false)
  }, [id])

  const loadFiles = useCallback(async () => {
    const res = await fetch(`/api/clients/${id}/files`).then(r => r.json()).catch(() => ({}))
    setFiles({ contratos: res.contratos ?? [], 'identidade-visual': res['identidade-visual'] ?? [], financeiro: res.financeiro ?? [], outros: res.outros ?? [] })
  }, [id])

  function slugify(s: string) {
    return s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
  }

  function filesForSlot(folderFiles: FileEntry[], slotLabel: string): FileEntry[] {
    const slug = slugify(slotLabel) + '_'
    return folderFiles.filter(f => {
      const original = f.name.replace(/^\d+_/, '')
      return original.toLowerCase().startsWith(slug)
    })
  }

  function extraFiles(folderFiles: FileEntry[], required: string[]): FileEntry[] {
    const prefixes = required.map(r => slugify(r) + '_')
    return folderFiles.filter(f => {
      const original = f.name.replace(/^\d+_/, '').toLowerCase()
      return !prefixes.some(p => original.startsWith(p))
    })
  }

  function openFilePicker(folder: FolderKey, slot?: string) {
    setPendingFolder(folder)
    setPendingSlot(slot ?? null)
    fileInputRef.current?.click()
  }

  function onFileSelected(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    if (!file) return
    setPendingFile(file)
    e.target.value = ''
  }

  async function confirmUpload() {
    if (!pendingFile) return
    setUploading(true)
    setUploadError('')
    const uploadName = pendingSlot
      ? `${slugify(pendingSlot)}_${pendingFile.name}`
      : pendingFile.name

    // 1. Pede pro servidor uma URL de upload assinada (só metadados, sem o arquivo)
    const res = await fetch(`/api/clients/${id}/files`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ folder: pendingFolder, filename: uploadName }),
    })
    const d = await res.json().catch(() => ({}))
    if (!res.ok) {
      setUploadError(d.error ?? 'Erro ao preparar envio')
      setUploading(false)
      return
    }

    // 2. Envia o arquivo direto do navegador pro Storage (sem passar pelo servidor)
    const supabase = createClient()
    const { error: uploadErr } = await supabase.storage
      .from('client-files')
      .uploadToSignedUrl(d.path, d.token, pendingFile)

    if (uploadErr) {
      setUploadError(uploadErr.message || 'Erro ao enviar arquivo')
    } else {
      setPendingFile(null)
      setPendingSlot(null)
      await loadFiles()
    }
    setUploading(false)
  }

  async function downloadFile(folder: string, filename: string, original: string) {
    const res = await fetch(`/api/clients/${id}/files/${folder}?name=${encodeURIComponent(filename)}`)
    const data = await res.json()
    if (data.url) {
      const a = document.createElement('a')
      a.href = data.url
      a.download = original
      a.target = '_blank'
      a.click()
    }
  }

  async function deleteFile(folder: string, filename: string) {
    if (!confirm('Apagar este arquivo?')) return
    await fetch(`/api/clients/${id}/files/${folder}?name=${encodeURIComponent(filename)}`, { method: 'DELETE' })
    await loadFiles()
  }

  useEffect(() => { load() }, [load])
  useEffect(() => { loadFiles() }, [loadFiles])
  useEffect(() => {
    const tab = searchParams.get('tab')
    if (tab === 'editorial') setActiveTab('editorial')
  }, [searchParams])

  const loadEditorial = useCallback(async () => {
    setEditorialLoading(true)
    const res = await fetch(`/api/editorial-lines?client_id=${id}`).then(r => r.json()).catch(() => [])
    const line = Array.isArray(res) && res.length > 0 ? res[0] as EditorialLine : null
    setEditorial(line)
    setEditorialPdfUrl(null)
    setEditorialLoading(false)
  }, [id])

  useEffect(() => { loadEditorial() }, [loadEditorial])

  const loadWeeklyReports = useCallback(async () => {
    setLoadingReports(true)
    const res = await fetch(`/api/weekly-reports?client_id=${id}`).then(r => r.json()).catch(() => [])
    setWeeklyReports(Array.isArray(res) ? res : [])
    setLoadingReports(false)
  }, [id])

  useEffect(() => { loadWeeklyReports() }, [loadWeeklyReports])

  async function loadEditorialPdf() {
    if (!editorial) return
    const res = await fetch(`/api/editorial-lines/${editorial.id}`).then(r => r.json()).catch(() => ({}))
    if (res.url) setEditorialPdfUrl(res.url)
  }

  async function uploadEditorial(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (file.type !== 'application/pdf') { setEditorialError('Apenas arquivos PDF são aceitos'); return }
    setEditorialUploading(true)
    setEditorialError('')
    const fd = new FormData()
    fd.append('file', file)
    fd.append('client_id', id)
    const res = await fetch('/api/editorial-lines', { method: 'POST', body: fd })
    if (!res.ok) {
      const d = await res.json().catch(() => ({}))
      setEditorialError(d.error ?? 'Erro ao enviar PDF')
    } else {
      await loadEditorial()
    }
    setEditorialUploading(false)
  }

  async function deleteEditorial() {
    if (!editorial || !confirm('Remover a linha editorial atual?')) return
    await fetch(`/api/editorial-lines/${editorial.id}`, { method: 'DELETE' })
    setEditorial(null)
    setEditorialPdfUrl(null)
  }

  async function saveClient() {
    setSaving(true)
    await fetch(`/api/clients/${id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form),
    })
    setSaving(false)
    setEditing(false)
    load()
  }

  async function addService() {
    setServiceError('')
    if (!newService.name.trim()) { setServiceError('Informe o nome'); return }
    if (!newService.amount || isNaN(parseFloat(newService.amount))) { setServiceError('Informe o valor'); return }
    setSavingService(true)
    const res = await fetch('/api/services', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ...newService, client_id: id, amount: parseFloat(newService.amount) }),
    })
    if (!res.ok) { setServiceError('Erro ao salvar'); setSavingService(false); return }
    setSavingService(false)
    setShowNewService(false)
    setNewService({ name: '', type: 'recorrente', amount: '', recurrence: 'mensal', started_at: new Date().toISOString().split('T')[0], first_charge_date: '' })
    load()
  }

  function startEditService(s: Service) {
    setEditingService(s.id)
    setEditServiceForm({ name: s.name, amount: String(s.amount), recurrence: s.recurrence ?? 'mensal', contract_end: s.contract_end ?? '', effective_date: new Date().toISOString().split('T')[0], first_charge_date: s.first_charge_date ?? '', update_pending: true })
  }

  async function saveEditService(serviceId: string, originalAmount: number) {
    setSavingEditService(true)
    const newAmount = parseFloat(editServiceForm.amount)
    const amountChanged = newAmount !== originalAmount
    await fetch(`/api/services/${serviceId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: editServiceForm.name,
        amount: newAmount,
        recurrence: editServiceForm.recurrence,
        contract_end: editServiceForm.contract_end || null,
        effective_date: amountChanged && editServiceForm.update_pending ? editServiceForm.effective_date : undefined,
        first_charge_date: editServiceForm.first_charge_date || null,
      }),
    })
    setSavingEditService(false)
    setEditingService(null)
    load()
  }

  async function toggleService(serviceId: string, active: boolean) {
    await fetch(`/api/services/${serviceId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ active: !active }),
    })
    load()
  }

  async function deleteClient() {
    setDeleting(true)
    await fetch(`/api/clients/${id}`, { method: 'DELETE' })
    router.push('/clientes')
  }

  async function markPaid(chargeId: string, isPaid: boolean) {
    await fetch(`/api/charges/${chargeId}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: isPaid ? 'unpay' : 'pay' }),
    })
    load()
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  if (!client) {
    return (
      <div className="text-center py-20">
        <p className="text-muted-foreground">Cliente não encontrado</p>
        <button onClick={() => router.push('/clientes')} className="text-ink text-body mt-2 hover:underline">Voltar</button>
      </div>
    )
  }

  const mrr = client.services.filter(s => s.type === 'recorrente' && s.active).reduce((sum, s) => sum + Number(s.amount), 0)
  const activeServices = client.services.filter(s => s.active).length
  const chargesWithStatus = charges.map(c => {
    let status = 'pendente'
    if (c.paid_at) status = 'pago'
    else if ((c as Charge & { services?: { active: boolean } | null }).services?.active === false) status = 'encerrado'
    else if (new Date(c.due_date) < new Date(new Date().toDateString())) status = 'atrasado'
    return { ...c, status }
  })
  const totalReceived = chargesWithStatus.filter(c => c.status === 'pago').reduce((sum, c) => sum + Number(c.amount), 0)
  const totalPending = chargesWithStatus.filter(c => c.status === 'pendente').reduce((sum, c) => sum + Number(c.amount), 0)
  const totalOverdue = chargesWithStatus.filter(c => c.status === 'atrasado').reduce((sum, c) => sum + Number(c.amount), 0)

  const TAB_LIST = ([
    ['visao', 'Visão geral', Home], ['diagnostico', 'Diagnóstico', ClipboardList], ['servicos', 'Serviços', Layers], ['tarefas', 'Tarefas', CheckCircle2],
    ['financeiro', 'Financeiro', Wallet], ['relatorios', 'Relatórios', BarChart3], ['documentos', 'Documentos', FolderOpen],
    ['historico', 'Histórico', HistoryIcon], ['editorial', 'Editorial', BookOpen],
  ] as const).filter(([tab]) => !isJulia || (tab !== 'servicos' && tab !== 'financeiro'))
  const startedLabel = client.started_at ? `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(client.started_at.slice(5, 7)) - 1]}/${client.started_at.slice(0, 4)}` : '—'

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex items-center gap-3 md:gap-4">
        <button onClick={() => router.push('/clientes')} aria-label="Voltar para Clientes" className="w-10 h-10 rounded-full flex items-center justify-center hover:bg-surface-2 shrink-0 -ml-2"><ArrowLeft size={20} /></button>
        <ClientAvatar name={client.name} logoUrl={client.logo_url} size={60} square className="shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-3 flex-wrap">
            <h1 className="text-display md:text-display leading-tight font-extrabold tracking-[-0.025em] truncate">{client.name}</h1>
            <span className={`text-caption font-semibold px-3 py-1 rounded-full ${statusBadge[client.status]}`}>{statusLabel[client.status]}</span>
          </div>
          <p className="text-body md:text-body text-fg-2 mt-1">
            Cliente desde {startedLabel}
            {!isJulia && <span data-private=""> <span>· MRR: <span className="font-bold text-ink">{formatBRL(mrr)}</span></span></span>}
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button onClick={() => router.push(`/clientes/${id}/hub`)} className={`${btnPrimary} hidden md:inline-flex`}><Sparkles size={14} /> Hub da marca</button>
          <button onClick={() => router.push(`/clientes/${id}/hub`)} aria-label="Hub da marca" className={`${btnIcon} md:hidden`}><Sparkles size={16} /></button>
          {!isJulia && (
            <>
              <button onClick={() => setEditing(true)} aria-label="Editar cliente" title="Editar" className={btnIcon}><Edit2 size={15} /></button>
              <button onClick={() => setShowDelete(true)} aria-label="Excluir cliente" title="Excluir" className={`${btnIcon} hidden md:inline-flex text-danger/80 hover:text-danger`}><Trash2 size={15} /></button>
            </>
          )}
        </div>
      </div>

      {/* Tabs: no computador todas; no celular as 4 primeiras + Mais */}
      <div className="hidden md:flex flex-wrap gap-1 p-1 rounded-full bg-surface shadow-card w-fit max-w-full">
        {TAB_LIST.map(([tab, lbl, Icon]) => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`h-9 px-4 rounded-full text-body inline-flex items-center gap-2 ${activeTab === tab ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 hover:text-ink font-medium'}`}>
            <Icon size={16} strokeWidth={1.8} />{lbl}
          </button>
        ))}
      </div>
      <div className="md:hidden grid grid-cols-4 gap-1 p-1 rounded-full bg-surface shadow-card">
        {TAB_LIST.slice(0, 3).map(([tab, lbl]) => (
          <button key={tab} onClick={() => setActiveTab(tab)}
            className={`h-9 rounded-full text-caption truncate px-1 ${activeTab === tab ? 'bg-ink text-on-ink font-semibold' : 'text-fg-3 font-medium'}`}>{tab === 'visao' ? 'Geral' : lbl}</button>
        ))}
        <HubSelect value={TAB_LIST.slice(0, 3).some(([t]) => t === activeTab) ? '' : activeTab} onChange={e => e.target.value && setActiveTab(e.target.value as typeof activeTab)}
          aria-label="Mais abas"
          className={`h-9 rounded-full text-caption text-center appearance-none px-2 ${TAB_LIST.slice(0, 3).some(([t]) => t === activeTab) ? 'bg-transparent text-fg-3' : 'bg-ink text-on-ink font-semibold'}`}>
          <option value="">Mais ▾</option>
          {TAB_LIST.slice(3).map(([tab, lbl]) => <option key={tab} value={tab}>{lbl}</option>)}
        </HubSelect>
      </div>

      {/* Tab: Visão geral */}
      {activeTab === 'visao' && (
        <ClientOverview
          clientId={id}
          clientName={client.name}
          services={client.services}
          charges={chargesWithStatus}
          tasks={tasks}
          reports={weeklyReports}
          files={files}
          contractEnd={effectiveContractEnd(client, client.services)}
          email={client.email}
          phone={client.phone}
          hideFinance={isJulia}
          onTab={t => setActiveTab(t)}
        />
      )}

      {/* Tab: Serviços */}
      {!isJulia && activeTab === 'servicos' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <button
              onClick={() => setShowNewService(v => !v)}
              className="flex items-center gap-2 text-body text-ink hover:text-ink transition-colors"
            >
              <Plus size={14} /> Adicionar serviço
            </button>
          </div>

          {showNewService && (
            <div className="bg-surface border-ink/30 rounded-2xl p-5 space-y-4 shadow-card">
              <h3 className="text-body font-medium">Novo serviço</h3>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Nome *</label>
                  <input
                    type="text"
                    value={newService.name}
                    onChange={e => setNewService(s => ({ ...s, name: e.target.value }))}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Valor (R$) *</label>
                  <MoneyInput
                   
                    value={newService.amount}
                    onValueChange={v => setNewService(s => ({ ...s, amount: v }))}
                    className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                  />
                </div>
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Tipo</label>
                  <HubSelect value={newService.type} onChange={e => setNewService(s => ({ ...s, type: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors">
                    <option value="recorrente">Recorrente</option>
                    <option value="avulso">Avulso</option>
                  </HubSelect>
                </div>
                {newService.type === 'recorrente' && (
                  <div>
                    <label className="block text-caption text-muted-foreground mb-1">Recorrência</label>
                    <HubSelect value={newService.recurrence} onChange={e => setNewService(s => ({ ...s, recurrence: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors">
                      <option value="mensal">Mensal</option>
                      <option value="trimestral">Trimestral</option>
                      <option value="anual">Anual</option>
                    </HubSelect>
                  </div>
                )}
                <div>
                  <label className="block text-caption text-muted-foreground mb-1">Início</label>
                  <input type="date" value={newService.started_at} onChange={e => setNewService(s => ({ ...s, started_at: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
                </div>
                {newService.type === 'recorrente' && (
                  <div>
                    <label className="block text-caption text-muted-foreground mb-1">Cobrar a partir de <span className="text-fg-4">(opcional)</span></label>
                    <input type="date" value={newService.first_charge_date} onChange={e => setNewService(s => ({ ...s, first_charge_date: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
                    <p className="text-caption text-muted-foreground mt-1">Se o cliente entrou no meio do mês e só vai pagar mais pra frente, defina aqui.</p>
                  </div>
                )}
              </div>
              {serviceError && <p className="text-caption text-danger flex items-center gap-1"><AlertCircle size={11} />{serviceError}</p>}
              <div className="flex gap-3">
                <button onClick={() => { setShowNewService(false); setServiceError('') }} className="flex-1 border border-line text-body py-2 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
                <button onClick={addService} disabled={savingService} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body py-2 rounded-lg transition-colors disabled:opacity-60">
                  {savingService ? 'Salvando...' : 'Salvar'}
                </button>
              </div>
            </div>
          )}

          {client.services.length === 0 ? (
            <div className="bg-surface rounded-2xl p-10 text-center text-muted-foreground text-body shadow-card">
              Nenhum serviço cadastrado
            </div>
          ) : (
            <div className="space-y-2">
              {client.services.map(s => (
                <div key={s.id} className={`bg-surface border border-line rounded-xl overflow-hidden transition-opacity ${!s.active ? 'opacity-50' : ''}`}>
                  {editingService === s.id ? (
                    <div className="px-5 py-4 space-y-3">
                      <div className="grid grid-cols-2 gap-3">
                        <div>
                          <label className="block text-caption text-muted-foreground mb-1">Nome</label>
                          <input type="text" value={editServiceForm.name} onChange={e => setEditServiceForm(f => ({ ...f, name: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
                        </div>
                        <div>
                          <label className="block text-caption text-muted-foreground mb-1">Valor (R$)</label>
                          <MoneyInput value={editServiceForm.amount} onValueChange={v => setEditServiceForm(f => ({ ...f, amount: v }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
                        </div>
                        {s.type === 'recorrente' && (
                          <div>
                            <label className="block text-caption text-muted-foreground mb-1">Recorrência</label>
                            <HubSelect value={editServiceForm.recurrence} onChange={e => setEditServiceForm(f => ({ ...f, recurrence: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors">
                              <option value="mensal">Mensal</option>
                              <option value="trimestral">Trimestral</option>
                              <option value="anual">Anual</option>
                            </HubSelect>
                          </div>
                        )}
                        <div>
                          <label className="block text-caption text-muted-foreground mb-1">Término do contrato</label>
                          <input type="date" value={editServiceForm.contract_end} onChange={e => setEditServiceForm(f => ({ ...f, contract_end: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
                        </div>
                        {s.type === 'recorrente' && (
                          <div>
                            <label className="block text-caption text-muted-foreground mb-1">Cobrar a partir de</label>
                            <input type="date" value={editServiceForm.first_charge_date} onChange={e => setEditServiceForm(f => ({ ...f, first_charge_date: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
                            <p className="text-caption text-muted-foreground mt-1">Cobranças pendentes antes dessa data são removidas.</p>
                          </div>
                        )}
                      </div>
                      {parseFloat(editServiceForm.amount) !== Number(s.amount) && (
                        <div className="bg-ink/10 border border-ink/30 rounded-lg px-4 py-3 space-y-2">
                          <label className="flex items-start gap-2 text-body cursor-pointer">
                            <input type="checkbox" checked={editServiceForm.update_pending} onChange={e => setEditServiceForm(f => ({ ...f, update_pending: e.target.checked }))} className="mt-1 accent-ink" />
                            <span>Aplicar o novo valor nas cobranças já criadas
                              <span className="block text-caption text-muted-foreground">Desmarque pra mudar só o valor das próximas cobranças geradas. Pra mexer num mês específico, edite a cobrança dele no Financeiro.</span>
                            </span>
                          </label>
                          {editServiceForm.update_pending && (
                            <div>
                              <label className="block text-caption text-ink mb-2">Novo valor a partir de</label>
                              <input type="date" value={editServiceForm.effective_date} onChange={e => setEditServiceForm(f => ({ ...f, effective_date: e.target.value }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
                              <p className="text-caption text-muted-foreground mt-2">Cobranças pendentes a partir desta data serão atualizadas. As anteriores permanecem como estão.</p>
                            </div>
                          )}
                        </div>
                      )}
                      <div className="flex gap-3 pt-1">
                        <button onClick={() => setEditingService(null)} className="flex-1 border border-line text-body py-2 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
                        <button onClick={() => saveEditService(s.id, Number(s.amount))} disabled={savingEditService} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body py-2 rounded-lg transition-colors disabled:opacity-60">
                          {savingEditService ? 'Salvando...' : 'Salvar'}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="px-5 py-4 flex items-center justify-between">
                      <div>
                        <p className="text-body font-medium">{s.name}</p>
                        <p className="text-caption text-muted-foreground mt-1">
                          {s.type === 'recorrente' ? `Recorrente · ${recurrenceLabel[s.recurrence ?? 'mensal']}` : 'Avulso'}
                          {' · '}Início {formatDate(s.started_at)}
                        </p>
                        {s.contract_end && (() => {
                          const today = new Date().toISOString().split('T')[0]
                          const daysLeft = Math.round((new Date(s.contract_end + 'T12:00:00Z').getTime() - new Date(today + 'T12:00:00Z').getTime()) / 86400000)
                          const isExpired = daysLeft < 0
                          const isSoon = daysLeft >= 0 && daysLeft <= 30
                          return (
                            <span className={`flex items-center gap-1 text-caption mt-1 ${isExpired ? 'text-danger' : isSoon ? 'text-warning' : 'text-muted-foreground'}`}>
                              <Clock size={9} />
                              {isExpired ? `Vencido há ${Math.abs(daysLeft)}d` : isSoon ? `Renova em ${daysLeft}d` : `Até ${formatDate(s.contract_end)}`}
                            </span>
                          )
                        })()}
                        {s.first_charge_date && s.first_charge_date > new Date().toISOString().split('T')[0] && (
                          <span className="flex items-center gap-1 text-caption mt-1 text-ink">
                            <Clock size={9} /> Primeira cobrança em {formatDate(s.first_charge_date)}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-body font-semibold">{formatBRL(Number(s.amount))}</span>
                        <button onClick={() => startEditService(s)} className="text-muted-foreground hover:text-ink transition-colors">
                          <Edit2 size={14} />
                        </button>
                        <button onClick={() => toggleService(s.id, s.active)} className="text-muted-foreground hover:text-foreground transition-colors">
                          {s.active ? <CheckCircle size={15} className="text-success" /> : <XCircle size={15} />}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Financeiro */}
      {!isJulia && activeTab === 'financeiro' && (
        <div className="space-y-4">
          {chargesWithStatus.length === 0 ? (
            <div className="bg-surface rounded-2xl p-10 text-center text-muted-foreground text-body shadow-card">
              Nenhuma cobrança registrada
            </div>
          ) : (
            <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-line">
                    {['Descrição', 'Vencimento', 'Valor', 'Status', ''].map(h => (
                      <th key={h} className="text-left text-caption text-muted-foreground font-medium px-5 py-3">{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {chargesWithStatus.map(c => (
                    <tr key={c.id} className="border-b border-line last:border-0">
                      <td className="px-5 py-4 text-body">{c.description}</td>
                      <td className="px-5 py-4 text-body text-muted-foreground">{formatDate(c.due_date)}</td>
                      <td className="px-5 py-4 text-body font-medium">{formatBRL(Number(c.amount))}</td>
                      <td className="px-5 py-4">
                        <span className={`text-caption font-medium px-2 py-1 rounded-full ${chargeStatusStyle[c.status]}`}>
                          {chargeStatusLabel[c.status] ?? c.status}
                        </span>
                      </td>
                      <td className="px-5 py-4">
                        <div className="flex items-center gap-2">
                          <button
                            onClick={() => markPaid(c.id, !!c.paid_at)}
                            className={`flex items-center gap-2 text-caption font-medium px-3 py-2 rounded-lg transition-colors ${
                              c.paid_at
                                ? 'border border-line text-muted-foreground hover:text-foreground'
                                : 'bg-success/10 text-success hover:bg-success/20 border border-success/20'
                            }`}
                          >
                            <Check size={11} />
                            {c.paid_at ? 'Desfazer' : 'Marcar pago'}
                          </button>
                          {!c.paid_at && c.status !== 'encerrado' && (
                            <button
                              onClick={() => setWhatsAppCharge(c as Charge & { status: string })}
                              title="Gerar cobrança via WhatsApp"
                              className="flex items-center gap-1 text-caption px-3 py-2 rounded-lg border border-[#25d366]/30 text-[#25d366] hover:bg-[#25d366]/10 transition-colors"
                            >
                              <MessageCircle size={11} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab: Tarefas */}
      {activeTab === 'tarefas' && (
        <div className="space-y-2">
          {tasks.length === 0 ? (
            <div className="bg-surface rounded-2xl p-10 text-center text-muted-foreground text-body shadow-card">
              Nenhuma tarefa para este cliente
            </div>
          ) : (
            <div className="space-y-2">
              {tasks.map(task => {
                const today = new Date().toISOString().split('T')[0]
                const isOverdue = task.due_date && task.due_date < today && task.status !== 'concluido'
                const priorityColor = task.priority === 'alta' ? 'text-danger bg-danger/10' : task.priority === 'media' ? 'text-warning bg-warning/10' : 'text-muted-foreground bg-surface-3'
                const statusColor = task.status === 'concluido' ? 'text-success' : task.status === 'em_andamento' ? 'text-warning' : 'text-muted-foreground'
                const statusDot = task.status === 'concluido' ? 'bg-success' : task.status === 'em_andamento' ? 'bg-warning' : 'bg-surface-3'
                return (
                  <div key={task.id} className="bg-surface rounded-2xl px-5 py-4 flex items-start gap-4 shadow-card">
                    <div className={`w-2 h-2 rounded-full mt-2 shrink-0 ${statusDot}`} />
                    <div className="flex-1 min-w-0">
                      <p className={`text-body font-medium ${task.status === 'concluido' ? 'line-through text-muted-foreground' : ''}`}>{task.title}</p>
                      {task.description && <p className="text-caption text-muted-foreground mt-1 truncate">{task.description}</p>}
                      <div className="flex items-center gap-2 mt-2">
                        <span className={`text-caption px-2 py-1 rounded-full ${priorityColor}`}>{task.priority}</span>
                        <span className={`text-caption ${statusColor}`}>{task.status.replace('_', ' ')}</span>
                        {task.due_date && (
                          <span className={`text-caption ${isOverdue ? 'text-danger' : 'text-muted-foreground'}`}>
                            {isOverdue ? '⚠ ' : ''}{formatDate(task.due_date)}
                          </span>
                        )}
                        {task.assignees && task.assignees.length > 0 && (
                          <span className="text-caption text-muted-foreground">{task.assignees.map(a => a.name).join(', ')}</span>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* Tab: Relatórios */}
      {activeTab === 'relatorios' && (
        <div className="space-y-4">
          {loadingReports ? (
            <div className="flex items-center justify-center h-32">
              <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
            </div>
          ) : weeklyReports.length === 0 ? (
            <div className="bg-surface rounded-2xl p-10 text-center shadow-card">
              <p className="text-body text-muted-foreground">Nenhum relatório ainda</p>
              <p className="text-caption text-muted-foreground mt-1">O primeiro é gerado toda sexta-feira às 17h</p>
            </div>
          ) : (
            weeklyReports.map(r => (
              <div key={r.id} className="bg-surface rounded-2xl p-5 shadow-card">
                <p className="text-caption text-muted-foreground mb-3">{formatDate(r.week_start)} – {formatDate(r.week_end)}</p>
                <p className="text-body leading-relaxed whitespace-pre-wrap mb-4">{r.summary}</p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="bg-surface-2/70 rounded-xl p-3">
                    <p className="text-caption text-muted-foreground mb-1">Tarefas concluídas</p>
                    <p className="text-title font-semibold">{r.data.atual.tarefas_concluidas}</p>
                  </div>
                  <div className="bg-surface-2/70 rounded-xl p-3">
                    <p className="text-caption text-muted-foreground mb-1">Publicados no mês</p>
                    <p className="text-title font-semibold">
                      {r.data.atual.conteudos_publicados_mes ?? '—'}
                      {r.data.atual.meta_conteudo_mes ? <span className="text-muted-foreground text-caption font-normal"> / {r.data.atual.meta_conteudo_mes}</span> : null}
                    </p>
                  </div>
                  <div className="bg-surface-2/70 rounded-xl p-3">
                    <p className="text-caption text-muted-foreground mb-1">Conteúdo publicado</p>
                    <p className="text-title font-semibold">{r.data.atual.conteudos_publicados}</p>
                  </div>
                  <div className="bg-surface-2/70 rounded-xl p-3">
                    <p className="text-caption text-muted-foreground mb-1">Conteúdo atrasado</p>
                    <p className={`text-title font-semibold ${r.data.atual.conteudos_atrasados > 0 ? 'text-danger' : ''}`}>{r.data.atual.conteudos_atrasados}</p>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Documentos */}
      {activeTab === 'documentos' && (
        <div className="space-y-4">
          {/* Input oculto controlado por ref */}
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            onChange={onFileSelected}
            accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg,.webp,.svg,.ai,.eps,.zip"
          />

          {openFolder === null ? (
            /* ── Vista: grade de pastas ── */
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              {FOLDERS.filter(f => !isJulia || f.key === 'identidade-visual' || f.key === 'outros').map(folder => {
                const folderFiles = files[folder.key] ?? []
                const filled = folder.required.filter(r => filesForSlot(folderFiles, r).length > 0).length
                const total = folder.required.length
                const pct = total > 0 ? Math.round((filled / total) * 100) : null
                const allDone = pct === 100
                return (
                  <button
                    key={folder.key}
                    onClick={() => setOpenFolder(folder.key)}
                    className="bg-surface rounded-2xl p-5 flex flex-col items-center gap-3 hover:bg-surface-2 transition-all text-center group shadow-card"
                  >
                    {/* Ícone de pasta */}
                    <div className="relative mt-1">
                      <Folder
                        size={64}
                        strokeWidth={1}
                        style={{ color: folder.color }}
                        className="drop-shadow-sm"
                      />
                      {folderFiles.length > 0 && (
                        <span
                          className="absolute -top-1 -right-2 text-caption font-bold w-5 h-5 rounded-full flex items-center justify-center text-on-ink"
                          style={{ background: folder.color }}
                        >
                          {folderFiles.length}
                        </span>
                      )}
                      {allDone && (
                        <CheckCircle size={16} className="absolute -bottom-1 -right-2 text-success bg-surface rounded-full" />
                      )}
                    </div>
                    {/* Nome e progresso */}
                    <div className="w-full">
                      <p className="text-body font-medium">{folder.label}</p>
                      {pct !== null && (
                        <>
                          <p className="text-caption text-muted-foreground mt-1">
                            {filled}/{total} obrigatórios
                          </p>
                          <div className="w-full h-1 bg-surface-3 rounded-full overflow-hidden mt-2">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{ width: `${pct}%`, backgroundColor: folder.color }}
                            />
                          </div>
                        </>
                      )}
                    </div>
                  </button>
                )
              })}
            </div>
          ) : (() => {
            /* ── Vista: interior de uma pasta ── */
            const folder = FOLDERS.find(f => f.key === openFolder)!
            const folderFiles = files[openFolder] ?? []
            const extras = extraFiles(folderFiles, folder.required)

            return (
              <div className="space-y-4">
                {/* Header da pasta */}
                <div className="flex items-center justify-between">
                  <button
                    onClick={() => { setOpenFolder(null); setPendingFile(null); setUploadError('') }}
                    className="flex items-center gap-2 text-body text-muted-foreground hover:text-foreground transition-colors"
                  >
                    <ChevronLeft size={15} /> Pastas
                  </button>
                  <div className="flex items-center gap-2">
                    <Folder size={16} strokeWidth={1.5} style={{ color: folder.color }} />
                    <span className="text-body font-semibold">{folder.label}</span>
                  </div>
                  <button
                    onClick={() => openFilePicker(openFolder)}
                    className="flex items-center gap-2 text-caption border border-line hover:border-ink/40 text-muted-foreground hover:text-ink px-3 py-2 rounded-lg transition-colors"
                  >
                    <Upload size={11} /> Novo arquivo
                  </button>
                </div>

                {/* Confirmação de upload */}
                {pendingFile && (
                  <div className="bg-surface border-ink/30 rounded-2xl p-5 space-y-3 shadow-card">
                    <div className="flex items-center gap-3">
                      <div className="w-9 h-9 rounded-lg bg-ink/10 flex items-center justify-center shrink-0">
                        <File size={15} className="text-ink" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-body font-medium truncate">{pendingFile.name}</p>
                        <p className="text-caption text-muted-foreground">
                          {pendingSlot ? `→ ${pendingSlot}` : folder.label} ·{' '}
                          {pendingFile.size > 1024 * 1024
                            ? `${(pendingFile.size / 1024 / 1024).toFixed(1)} MB`
                            : `${Math.round(pendingFile.size / 1024)} KB`}
                        </p>
                      </div>
                    </div>
                    {uploadError && (
                      <p className="text-caption text-danger flex items-center gap-1">
                        <AlertCircle size={12} />{uploadError}
                      </p>
                    )}
                    <div className="flex gap-3">
                      <button
                        onClick={() => { setPendingFile(null); setPendingSlot(null); setUploadError('') }}
                        className="flex-1 border border-line text-body py-2 rounded-lg hover:bg-surface-2 transition-colors"
                      >
                        Cancelar
                      </button>
                      <button
                        onClick={confirmUpload}
                        disabled={uploading}
                        className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body py-2 rounded-lg transition-colors disabled:opacity-60"
                      >
                        {uploading ? 'Enviando...' : 'Enviar'}
                      </button>
                    </div>
                  </div>
                )}

                {/* Itens obrigatórios */}
                <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
                  <div className="px-5 py-3 border-b border-line flex items-center justify-between">
                    <p className="text-caption font-medium text-muted-foreground">Documentos obrigatórios</p>
                    <span className="text-caption text-muted-foreground">
                      {folder.required.filter(r => filesForSlot(folderFiles, r).length > 0).length}/{folder.required.length}
                    </span>
                  </div>
                  <div className="divide-y divide-line">
                    {folder.required.map(slot => {
                      const slotFiles = filesForSlot(folderFiles, slot)
                      const done = slotFiles.length > 0
                      return (
                        <div
                          key={slot}
                          className={`px-5 py-4 flex items-center gap-3 ${done ? 'bg-surface' : 'bg-surface'}`}
                        >
                          {done
                            ? <CheckCircle size={14} className="text-success shrink-0" />
                            : <div className="w-3.5 h-3.5 rounded-full border-2 border-line-strong shrink-0" />
                          }
                          <span className={`text-body flex-1 min-w-0 truncate ${done ? 'text-foreground' : 'text-muted-foreground'}`}>
                            {slot}
                          </span>
                          {done ? (
                            <div className="flex items-center gap-1 shrink-0">
                              {slotFiles.map(f => {
                                const slotSlug = slugify(slot) + '_'
                                const original = f.name.replace(/^\d+_/, '').replace(new RegExp(`^${slotSlug}`, 'i'), '') || slot
                                const size = f.metadata?.size
                                const sizeLabel = size
                                  ? size > 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)}MB` : `${Math.round(size / 1024)}KB`
                                  : ''
                                return (
                                  <div key={f.name} className="flex items-center gap-2">
                                    <span className="text-caption text-muted-foreground hidden sm:block max-w-[110px] truncate">
                                      {original}{sizeLabel ? ` · ${sizeLabel}` : ''}
                                    </span>
                                    <button
                                      onClick={() => downloadFile(openFolder, f.name, original)}
                                      className="text-muted-foreground hover:text-ink transition-colors p-1"
                                      title="Baixar"
                                    >
                                      <Download size={13} />
                                    </button>
                                    <button
                                      onClick={() => deleteFile(openFolder, f.name)}
                                      className="text-muted-foreground hover:text-danger transition-colors p-1"
                                      title="Apagar"
                                    >
                                      <Trash2 size={13} />
                                    </button>
                                  </div>
                                )
                              })}
                            </div>
                          ) : (
                            <button
                              onClick={() => openFilePicker(openFolder, slot)}
                              className="shrink-0 flex items-center gap-1 text-caption text-muted-foreground hover:text-ink border border-line hover:border-ink/40 px-2 py-1 rounded-md transition-colors"
                            >
                              <Upload size={10} /> Upload
                            </button>
                          )}
                        </div>
                      )
                    })}
                  </div>
                </div>

                {/* Outros arquivos */}
                {extras.length > 0 && (
                  <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
                    <div className="px-5 py-3 border-b border-line">
                      <p className="text-caption font-medium text-muted-foreground">
                        Outros arquivos ({extras.length})
                      </p>
                    </div>
                    <div className="divide-y divide-line">
                      {extras.map(f => {
                        const original = f.name.replace(/^\d+_/, '')
                        const size = f.metadata?.size
                        const sizeLabel = size
                          ? size > 1024 * 1024 ? `${(size / 1024 / 1024).toFixed(1)} MB` : `${Math.round(size / 1024)} KB`
                          : ''
                        return (
                          <div key={f.name} className="px-5 py-3 flex items-center gap-3 bg-surface">
                            <File size={13} className="text-muted-foreground shrink-0" />
                            <div className="flex-1 min-w-0">
                              <p className="text-body truncate">{original}</p>
                              {sizeLabel && <p className="text-caption text-muted-foreground">{sizeLabel}</p>}
                            </div>
                            <button
                              onClick={() => downloadFile(openFolder, f.name, original)}
                              className="text-muted-foreground hover:text-ink transition-colors"
                              title="Baixar"
                            >
                              <Download size={14} />
                            </button>
                            <button
                              onClick={() => deleteFile(openFolder, f.name)}
                              className="text-muted-foreground hover:text-danger transition-colors"
                              title="Apagar"
                            >
                              <Trash2 size={14} />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </div>
            )
          })()}
        </div>
      )}

      {activeTab === 'diagnostico' && <DiagnosticoTab clientId={id} />}

      {/* Tab: Histórico */}
      {activeTab === 'historico' && (
        <div className="space-y-2">
          {client.status_history.length === 0 ? (
            <div className="bg-surface rounded-2xl p-10 text-center text-muted-foreground text-body shadow-card">
              Nenhuma alteração de status registrada
            </div>
          ) : (
            <div className="bg-surface rounded-2xl divide-y divide-line shadow-card">
              {client.status_history.map(h => (
                <div key={h.id} className="px-5 py-4 flex items-center gap-4">
                  <div className="w-2 h-2 rounded-full bg-ink shrink-0" />
                  <div>
                    <p className="text-body">
                      <span className="text-muted-foreground">{statusLabel[h.old_status ?? ''] ?? '—'}</span>
                      {' → '}
                      <span className="font-medium">{statusLabel[h.new_status]}</span>
                    </p>
                    {h.note && <p className="text-caption text-muted-foreground mt-1">{h.note}</p>}
                  </div>
                  <span className="ml-auto text-caption text-muted-foreground">{formatDate(h.changed_at)}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Tab: Editorial */}
      {activeTab === 'editorial' && (
        <div className="space-y-4">
          <input ref={editorialInputRef} type="file" accept="application/pdf" className="hidden" onChange={uploadEditorial} />

          {editorialLoading ? (
            <div className="flex items-center justify-center h-32">
              <div className="w-5 h-5 border-2 border-ink border-t-transparent rounded-full animate-spin" />
            </div>
          ) : editorial ? (() => {
            const today = new Date().toISOString().slice(0, 10)
            const validUntil = new Date(editorial.valid_until + 'T12:00:00Z')
            const daysLeft = Math.round((validUntil.getTime() - new Date(today + 'T12:00:00Z').getTime()) / 86400000)
            const isExpired = daysLeft < 0
            const isSoon5 = daysLeft >= 0 && daysLeft <= 5
            const isSoon15 = daysLeft >= 0 && daysLeft <= 15
            const isSoon30 = daysLeft >= 0 && daysLeft <= 30
            const statusColor = isExpired ? 'text-danger bg-danger/10 border-danger/20'
              : isSoon5 ? 'text-danger bg-danger/10 border-danger/20'
              : isSoon15 ? 'text-warning bg-warning/10 border-warning/20'
              : isSoon30 ? 'text-warning bg-warning/10 border-warning/20'
              : 'text-success bg-success/10 border-success/20'
            const statusText = isExpired
              ? `Expirado há ${Math.abs(daysLeft)} dia${Math.abs(daysLeft) !== 1 ? 's' : ''}`
              : `${daysLeft} dia${daysLeft !== 1 ? 's' : ''} restante${daysLeft !== 1 ? 's' : ''}`

            return (
              <div className="space-y-4">
                {/* Card da linha editorial vigente */}
                <div className="bg-surface rounded-2xl p-5 space-y-4 shadow-card">
                  <div className="flex items-start justify-between gap-4">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <div className="w-10 h-10 rounded-lg bg-ink/10 flex items-center justify-center shrink-0">
                        <File size={18} className="text-ink" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-body font-medium truncate">{editorial.pdf_name}</p>
                        <p className="text-caption text-muted-foreground mt-1">
                          Vigência: {formatDate(editorial.valid_from)} → {formatDate(editorial.valid_until)}
                        </p>
                      </div>
                    </div>
                    <span className={`text-caption font-medium px-3 py-1 rounded-full border shrink-0 ${statusColor}`}>
                      {statusText}
                    </span>
                  </div>

                  {/* Barra de progresso */}
                  {(() => {
                    const total = 90
                    const used = total - Math.max(daysLeft, 0)
                    const pct = Math.min(Math.round((used / total) * 100), 100)
                    const barColor = isExpired || isSoon5 ? '#ef4444' : isSoon15 ? '#f59e0b' : isSoon30 ? '#f59e0b' : '#22c55e'
                    return (
                      <div>
                        <div className="flex items-center justify-between text-caption text-muted-foreground mb-2">
                          <span>Início: {formatDate(editorial.valid_from)}</span>
                          <span>{pct}% utilizado</span>
                          <span>Fim: {formatDate(editorial.valid_until)}</span>
                        </div>
                        <div className="w-full h-2 bg-surface-3 rounded-full overflow-hidden">
                          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: barColor }} />
                        </div>
                      </div>
                    )
                  })()}

                  {/* Ações */}
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      onClick={async () => { await loadEditorialPdf(); }}
                      className="flex items-center gap-2 text-caption border border-line hover:border-ink/40 text-muted-foreground hover:text-ink px-3 py-2 rounded-lg transition-colors"
                    >
                      <Eye size={12} /> Visualizar PDF
                    </button>
                    <button
                      onClick={() => editorialInputRef.current?.click()}
                      disabled={editorialUploading}
                      className="flex items-center gap-2 text-caption border border-line hover:border-ink/40 text-muted-foreground hover:text-ink px-3 py-2 rounded-lg transition-colors disabled:opacity-50"
                    >
                      <Upload size={12} /> {editorialUploading ? 'Enviando...' : 'Substituir PDF'}
                    </button>
                    <button
                      onClick={deleteEditorial}
                      className="flex items-center gap-2 text-caption border border-danger/20 text-danger/60 hover:text-danger hover:border-danger/40 px-3 py-2 rounded-lg transition-colors ml-auto"
                    >
                      <Trash2 size={12} /> Remover
                    </button>
                  </div>

                  {editorialError && (
                    <p className="text-caption text-danger flex items-center gap-1"><AlertCircle size={11} />{editorialError}</p>
                  )}
                </div>

                {/* Alertas de notificação */}
                {(isSoon30 || isExpired) && (
                  <div className={`flex items-start gap-3 px-4 py-3 rounded-xl border text-caption ${isExpired || isSoon5 ? 'bg-danger/5 border-danger/20 text-danger' : 'bg-warning/5 border-warning/20 text-warning'}`}>
                    <AlertCircle size={14} className="mt-1 shrink-0" />
                    <div>
                      <p className="font-medium">
                        {isExpired ? 'Linha editorial expirada' : isSoon5 ? 'Expira em menos de 5 dias!' : isSoon15 ? 'Expira em menos de 15 dias' : 'Expira em menos de 30 dias'}
                      </p>
                      <p className="text-muted-foreground mt-1">Faça o upload de um novo PDF para renovar por mais 90 dias.</p>
                    </div>
                  </div>
                )}

                {/* Visualizador inline */}
                {editorialPdfUrl && (
                  <div className="bg-surface rounded-2xl overflow-hidden shadow-card">
                    <div className="flex items-center justify-between px-4 py-3 border-b border-line">
                      <span className="text-caption text-muted-foreground">{editorial.pdf_name}</span>
                      <div className="flex items-center gap-2">
                        <a href={editorialPdfUrl} target="_blank" rel="noopener noreferrer"
                          className="flex items-center gap-1 text-caption text-muted-foreground hover:text-ink transition-colors">
                          <Download size={12} /> Baixar
                        </a>
                        <button onClick={() => setEditorialPdfUrl(null)} className="text-muted-foreground hover:text-foreground transition-colors">
                          <X size={14} />
                        </button>
                      </div>
                    </div>
                    <iframe src={editorialPdfUrl} className="w-full h-[600px]" title="Linha Editorial" />
                  </div>
                )}
              </div>
            )
          })() : (
            /* Estado vazio */
            <div className="bg-surface rounded-2xl p-10 flex flex-col items-center gap-4 text-center shadow-card">
              <div className="w-12 h-12 rounded-xl bg-ink/10 flex items-center justify-center">
                <File size={22} className="text-ink" />
              </div>
              <div>
                <p className="text-body font-medium">Nenhuma linha editorial cadastrada</p>
                <p className="text-caption text-muted-foreground mt-1">Faça upload de um PDF com a linha editorial dos próximos 3 meses.</p>
              </div>
              {editorialError && (
                <p className="text-caption text-danger flex items-center gap-1"><AlertCircle size={11} />{editorialError}</p>
              )}
              <button
                onClick={() => { setEditorialError(''); editorialInputRef.current?.click() }}
                disabled={editorialUploading}
                className="flex items-center gap-2 bg-ink hover:bg-ink-hover text-on-ink text-body font-medium px-4 py-2 rounded-lg transition-colors disabled:opacity-60"
              >
                <Upload size={14} />
                {editorialUploading ? 'Enviando...' : 'Upload PDF'}
              </button>
            </div>
          )}
        </div>
      )}

      {/* Modal de confirmação de exclusão */}
      {showDelete && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-surface border-danger/30 rounded-2xl w-full max-w-sm p-6 shadow-float">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-9 h-9 rounded-lg bg-danger/10 flex items-center justify-center shrink-0">
                <Trash2 size={15} className="text-danger" />
              </div>
              <div>
                <h2 className="text-body font-semibold">Excluir cliente</h2>
                <p className="text-caption text-muted-foreground mt-1">Esta ação não pode ser desfeita</p>
              </div>
            </div>
            <p className="text-body text-muted-foreground mb-1">
              Você está prestes a excluir <strong className="text-foreground">{client?.name}</strong> permanentemente.
            </p>
            <p className="text-caption text-muted-foreground mb-5">
              Todos os serviços, cobranças e histórico deste cliente serão apagados.
            </p>
            <div className="flex gap-3">
              <button
                onClick={() => setShowDelete(false)}
                className="flex-1 border border-line text-body py-3 rounded-lg hover:bg-surface-2 transition-colors"
              >
                Cancelar
              </button>
              <button
                onClick={deleteClient}
                disabled={deleting}
                className="flex-1 bg-danger hover:bg-danger text-white text-body py-3 rounded-lg transition-colors disabled:opacity-60 font-medium"
              >
                {deleting ? 'Excluindo...' : 'Sim, excluir'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* WhatsApp modal */}
      {whatsAppCharge && client && (
        <WhatsAppMiniModal
          charge={whatsAppCharge}
          clientName={client.name}
          clientPhone={client.phone}
          onClose={() => setWhatsAppCharge(null)}
        />
      )}

      {/* Modal de edição */}
      {editing && (
        <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm">
          <div className="bg-surface rounded-2xl w-full max-w-md p-6 shadow-float">
            <div className="flex items-center justify-between mb-5">
              <h2 className="text-title font-semibold">Editar cliente</h2>
              <button onClick={() => setEditing(false)} className="text-muted-foreground hover:text-foreground"><X size={16} /></button>
            </div>
            <div className="space-y-3">
              <LogoField name={form.name ?? client.name} value={form.logo_url ?? null} onChange={url => setForm(f => ({ ...f, logo_url: url }))} />
              <Field label="Nome" value={form.name ?? ''} onChange={v => setForm(f => ({ ...f, name: v }))} />
              <Field label="Email" value={form.email ?? ''} onChange={v => setForm(f => ({ ...f, email: v }))} type="email" />
              <Field label="Telefone" value={form.phone ?? ''} onChange={v => setForm(f => ({ ...f, phone: v }))} />
              <Field label="Cliente desde" value={form.started_at ?? ''} onChange={v => setForm(f => ({ ...f, started_at: v }))} type="date" />
              <div>
                <label className="block text-caption text-muted-foreground mb-1">Dia de vencimento</label>
                <HubSelect
                  value={form.billing_day ?? ''}
                  onChange={e => setForm(f => ({ ...f, billing_day: e.target.value ? parseInt(e.target.value) : null }))}
                  className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                >
                  <option value="">Não definido</option>
                  {Array.from({ length: 28 }, (_, i) => i + 1).map(d => <option key={d} value={d}>Todo dia {d}</option>)}
                </HubSelect>
              </div>
              <div>
                <Field label="Fim do contrato (vazio = sem fim)" value={form.contract_end ?? ''} onChange={v => setForm(f => ({ ...f, contract_end: v || null }))} type="date" />
              </div>
              <div>
                <label className="block text-caption text-muted-foreground mb-1">Meta mensal de conteúdo (posts/mês)</label>
                <input
                  type="number"
                  min="0"
                  placeholder="Ex: 20"
                  value={form.monthly_content_quota ?? ''}
                  onChange={e => setForm(f => ({ ...f, monthly_content_quota: e.target.value ? parseInt(e.target.value) : null }))}
                  className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors"
                />
              </div>
              <div>
                <label className="block text-caption text-muted-foreground mb-1">Status</label>
                <HubSelect value={form.status} onChange={e => setForm(f => ({ ...f, status: e.target.value as Client['status'] }))} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors">
                  <option value="ativo">Ativo</option>
                  <option value="pausado">Pausado</option>
                  <option value="encerrado">Encerrado (vira cliente antigo)</option>
                </HubSelect>
                {form.status === 'encerrado' && client.status !== 'encerrado' && (
                  <p className="text-caption text-muted-foreground mt-2">Ao salvar, os serviços param de gerar cobrança e saem do MRR (cobranças já em aberto continuam). O cliente sai da lista e fica em Clientes → Antigos, com todo o histórico.</p>
                )}
              </div>
              <div>
                <label className="block text-caption text-muted-foreground mb-1">Observações</label>
                <textarea value={form.notes ?? ''} onChange={e => setForm(f => ({ ...f, notes: e.target.value }))} rows={3} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors resize-none" />
              </div>
              <div className="pt-1">
                <label className="flex items-center gap-2 text-caption cursor-pointer">
                  <input
                    type="checkbox"
                    checked={!!form.content_approval_enabled}
                    onChange={e => setForm(f => ({ ...f, content_approval_enabled: e.target.checked }))}
                    className="accent-ink"
                  />
                  Cliente pode aprovar/reprovar posts no link público
                </label>
              </div>
            </div>
            <div className="flex gap-3 mt-5">
              <button onClick={() => setEditing(false)} className="flex-1 border border-line text-body py-3 rounded-lg hover:bg-surface-2 transition-colors">Cancelar</button>
              <button onClick={saveClient} disabled={saving} className="flex-1 bg-ink hover:bg-ink-hover text-on-ink text-body py-3 rounded-lg transition-colors disabled:opacity-60">
                {saving ? 'Salvando...' : 'Salvar'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

function WhatsAppMiniModal({ charge, clientName, clientPhone, onClose }: {
  charge: Charge & { status: string }
  clientName: string
  clientPhone: string | null
  onClose: () => void
}) {
  const [pixKey] = useState(() => (typeof window !== 'undefined' ? localStorage.getItem('aura_pix_key') ?? '' : ''))
  const [agencyName] = useState(getAgencyName)
  const [copied, setCopied] = useState(false)

  const isOverdue = new Date(charge.due_date) < new Date(new Date().toDateString())
  const dueFormatted = new Date(charge.due_date + 'T12:00:00').toLocaleDateString('pt-BR')

  const msg = `Olá, ${clientName}! 👋\n\n${isOverdue ? '⚠️ Identificamos uma cobrança em aberto:' : 'Passando pra lembrar sobre a cobrança:'}\n\n📋 *${charge.description}*\n💰 *${formatBRL(Number(charge.amount))}*\n📅 Vencimento: ${dueFormatted}${isOverdue ? ' _(em atraso)_' : ''}\n\nPara realizar o pagamento via *PIX*:\n🔑 \`${pixKey || 'chave não configurada — acesse Configurações'}\`\n\n${pixKey ? 'É só copiar a chave acima e realizar o pagamento pelo seu banco. ✅\n\n' : ''}Qualquer dúvida, estamos à disposição! 😊\n\n_${agencyName}_`

  function copy() {
    navigator.clipboard.writeText(msg)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  function openWA() {
    const phone = clientPhone ? clientPhone.replace(/\D/g, '') : ''
    const url = phone ? `https://wa.me/55${phone}?text=${encodeURIComponent(msg)}` : `https://wa.me/?text=${encodeURIComponent(msg)}`
    window.open(url, '_blank')
  }

  return (
    <div className="fixed inset-0 bg-black/40 z-50 flex items-center justify-center p-4 backdrop-blur-sm" onClick={e => { if (e.target === e.currentTarget) onClose() }}>
      <div className="bg-surface rounded-2xl w-full max-w-lg p-6 space-y-4 shadow-float">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <MessageCircle size={15} className="text-[#25d366]" />
            <h2 className="text-body font-semibold">Mensagem de cobrança</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors"><X size={15} /></button>
        </div>
        {!pixKey && (
          <div className="bg-warning/10 border border-warning/20 rounded-lg px-3 py-3">
            <span className="text-warning text-caption">⚠️ Chave PIX não configurada. Acesse <strong>Configurações</strong>.</span>
          </div>
        )}
        <div className="bg-surface-2/70 rounded-xl p-4">
          <pre className="text-caption text-foreground whitespace-pre-wrap font-sans leading-relaxed">{msg}</pre>
        </div>
        <div className="flex gap-2">
          <button onClick={copy} className={`flex-1 flex items-center justify-center gap-2 text-body py-3 rounded-lg border transition-all ${copied ? 'border-success/40 text-success bg-success/5' : 'border-line text-foreground hover:bg-surface-2'}`}>
            {copied ? <><Check size={13} />Copiado!</> : <><Copy size={13} />Copiar</>}
          </button>
          <button onClick={openWA} className="flex-1 flex items-center justify-center gap-2 text-body py-3 rounded-lg bg-[#25d366] hover:bg-success text-white font-medium transition-colors">
            <MessageCircle size={13} />
            {clientPhone ? 'Abrir WhatsApp' : 'Abrir WhatsApp Web'}
          </button>
        </div>
      </div>
    </div>
  )
}

function Field({ label, value, onChange, type = 'text' }: { label: string; value: string; onChange: (v: string) => void; type?: string }) {
  return (
    <div>
      <label className="block text-caption text-muted-foreground mb-1">{label}</label>
      <input type={type} value={value} onChange={e => onChange(e.target.value)} className="w-full bg-canvas border border-line rounded-lg px-3 py-2 text-body focus:outline-none focus:border-ink transition-colors" />
    </div>
  )
}

// Logo do cliente (PNG ou JPG), redonda como foto de perfil. Vai pro R2 e é salva junto com o resto do cliente.
function LogoField({ name, value, onChange }: { name: string; value: string | null; onChange: (url: string | null) => void }) {
  const ref = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)
  const [error, setError] = useState('')
  async function pick(file: File | undefined) {
    if (!file) return
    setError('')
    if (!/\.(png|jpe?g)$/i.test(file.name) && !['image/png', 'image/jpeg'].includes(file.type)) { setError('Use uma imagem PNG ou JPG.'); return }
    setUploading(true)
    try { onChange(await uploadImage(file, file.type === 'image/png' || /\.png$/i.test(file.name) ? 'logo' : 'avatar')) }
    catch (e) { setError(e instanceof Error ? e.message : 'Erro ao enviar a logo') }
    setUploading(false)
  }
  return (
    <div>
      <label className="block text-caption text-muted-foreground mb-1">Logo</label>
      <div className="flex items-center gap-3">
        <ClientAvatar name={name} logoUrl={value} size={48} className="border border-line" />
        <button type="button" onClick={() => ref.current?.click()} disabled={uploading}
          className="text-caption px-3 py-2 rounded-lg border border-line hover:border-ink disabled:opacity-50 flex items-center gap-2">
          {uploading && <Loader2 size={12} className="animate-spin" />}{value ? 'Trocar logo' : 'Enviar logo'}
        </button>
        {value && !uploading && <button type="button" onClick={() => onChange(null)} className="text-caption text-muted-foreground hover:text-danger">Remover</button>}
        <input ref={ref} type="file" accept="image/png,image/jpeg" className="hidden" onChange={e => { pick(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {error && <p className="text-caption text-danger mt-1">{error}</p>}
    </div>
  )
}
