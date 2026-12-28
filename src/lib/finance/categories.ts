// Categorias de despesa da OWL (usadas no Financeiro e nas Configurações)
export const EXPENSE_CATEGORIES: Record<string, { label: string; color: string }> = {
  prolabore:  { label: 'Pró-labore',    color: 'var(--ink)' },
  aplicacao:  { label: 'Aplicação / aporte', color: '#e879f9' },
  salario:    { label: 'Salário',       color: '#818cf8' },
  freelancer: { label: 'Freelancer',    color: '#2dd4bf' },
  impostos:   { label: 'Impostos',      color: '#f59e0b' },
  aluguel:    { label: 'Aluguel',       color: '#60a5fa' },
  software:   { label: 'Software/Tools',color: '#34d399' },
  marketing:  { label: 'Marketing',     color: '#f472b6' },
  pessoal:    { label: 'Pessoal',       color: '#fb923c' },
  comida:     { label: 'Comida',        color: '#facc15' },
  transporte: { label: 'Transporte (Uber, combustível, estacionamento)', color: '#4ade80' },
  assinaturas:{ label: 'Assinaturas',   color: '#a78bfa' },
  reinvestimento:{ label: 'Reinvestimento (equipamentos, melhorias)', color: '#38bdf8' },
  outro:      { label: 'Outro',         color: '#6b7280' },
}
