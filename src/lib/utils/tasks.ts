import { countPostponed, type DueChange } from '@/lib/tasks/due'

interface RawAssigneeJoin {
  members: { id: string; name: string; initials: string; color: string; avatar_url?: string | null } | null
}

// Colunas das tarefas para as telas. O histórico de prazo (migration 070) vem junto;
// se a tabela ainda não existe, as rotas tentam de novo sem ele (TASK_SELECT_BASE).
export const TASK_SELECT_BASE = '*, clients(id, name), leads(id, company_name), task_assignees(members(*)), task_items(completed)'
export const TASK_SELECT_DUE = `${TASK_SELECT_BASE}, task_due_changes(old_date, new_date, changed_by, reason, changed_at)`
// + quantos comentários (migration 073)
export const TASK_SELECT = `${TASK_SELECT_DUE}, task_comments(count)`

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function flattenAssignees(row: any) {
  const { task_assignees, task_items, task_due_changes, task_comments, ...rest } = row
  const items = (task_items ?? []) as { completed: boolean }[]
  const changes = ((task_due_changes ?? []) as DueChange[]).slice().sort((a, b) => a.changed_at.localeCompare(b.changed_at))
  return {
    ...rest,
    items_total: items.length,
    items_done: items.filter(i => i.completed).length,
    due_changes: changes,
    postponed: countPostponed(changes),
    comments_count: Array.isArray(task_comments) ? Number(task_comments[0]?.count ?? 0) : 0,
    assignees: ((task_assignees ?? []) as RawAssigneeJoin[])
      .map(ta => ta.members)
      .filter((m): m is NonNullable<RawAssigneeJoin['members']> => !!m),
  }
}
