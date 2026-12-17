import { createServiceClient } from '@/lib/supabase/server'
import { type InfluencerRow, igHandle } from './contacts'
import { stageOf, type Activation } from './activations'
import { isDeal, resultsSummary, dealValue, isContentLate } from './deals'

type DB = ReturnType<typeof createServiceClient>
const day = (ts: string) => new Date(ts).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })

// Parte "influenciadores" do relatório de tarefas: ativações em andamento e o resultado das que terminaram no período.
// Se o SQL das ativações ainda não rodou, a parte simplesmente não aparece.
export async function influencerReportSection(db: DB, inicio: string, fim: string, hoje: string) {
  const { data: acts, error } = await db.from('influencer_activations').select('*, clients(id, name)').neq('status', 'cancelada')
  if (error) return null
  const list = (acts ?? []) as Activation[]
  const relevant = list.filter(a => a.status === 'andamento' || (day(a.updated_at) >= inicio && day(a.updated_at) <= fim))
  if (!relevant.length) return { ativacoes: [] }

  const { data: rows } = await db.from('influencers').select('*').in('activation_id', relevant.map(a => a.id))
  const contacts = (rows ?? []) as InfluencerRow[]
  return {
    como_ler: 'Ativações com influenciador em andamento e as concluídas no período. resultado só aparece quando já tem números (etapa 7). cpm = custo por mil visualizações.',
    ativacoes: relevant.map(a => {
      const deals = contacts.filter(c => c.activation_id === a.id && isDeal(c))
      const s = resultsSummary(deals)
      return {
        cliente: a.clients?.name ?? 'Sem cliente',
        objetivo: a.objective,
        situacao: a.status === 'concluida' ? 'concluída' : `etapa ${a.stage} · ${stageOf(a.stage).label}`,
        responsavel: a.status === 'andamento' ? a.stage_owner : null,
        prazo_da_etapa: a.status === 'andamento' ? a.stage_due : null,
        verba: a.budget,
        fechados: deals.map(c => ({
          perfil: igHandle(c) ?? c.name,
          valor: dealValue(c),
          postagem: c.post_date,
          conteudo: c.content_status ?? (c.content_url ? 'aguardando' : 'esperando o vídeo'),
          ...(isContentLate(c, hoje) && { alerta: 'vídeo atrasado' }),
          ...(c.post_url && { link: c.post_url }),
          ...(c.reach != null || c.views != null ? { alcance: c.reach, visualizacoes: c.views, interacoes: c.interactions, seguidores_novos: c.new_followers } : {}),
          ...(c.result_notes && { observacoes: c.result_notes }),
        })),
        ...(s.hasResults && { resultado: { investido: s.invested, alcance_total: s.reach, visualizacoes: s.views, interacoes: s.interactions, seguidores_novos: s.newFollowers, cpm: s.cpm } }),
      }
    }),
  }
}
