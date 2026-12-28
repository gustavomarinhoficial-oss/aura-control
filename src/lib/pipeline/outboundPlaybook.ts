// Roteiro do Outbound (prospecção ativa): o que fazer em cada estágio, com as mensagens e scripts
// prontos. Baseado nos scripts de prospecção e lembretes de reunião, adaptados pro MCI atual:
// clínicas de saúde e estética (odonto, estética/harmonização, biomedicina, dermato, psico, nutri...)
// na Barra, Recreio, Jacarepaguá e região. Canal principal: WhatsApp e Instagram.
// [NOME] / [NOME DO LEAD] viram o nome do contato e [SEU NOME] o nome de quem está usando o Hub.
// Os outros campos entre colchetes ([CASE 1], [DOR CAPTURADA], [LINK]...) são pra completar na hora.
//
// Cadência: os passos de "steps" são feitos um por vez, na ordem. "day" é o dia útil da cadência
// (0 = o dia em que o lead entrou no estágio) e vira o prazo do passo. "extras" são scripts de apoio,
// fora da sequência (ex.: quando quem atende é a recepção).

export type StepChannel = 'whatsapp' | 'ligacao' | 'acao'

export interface PlaybookStep {
  title: string
  channel: StepChannel
  day?: number          // dia útil da cadência (0 = entrada no estágio). Sem day = sem prazo fixo
  when?: string         // quando fazer, se não for por dia (ex.: "48h antes da reunião")
  before?: number       // horas antes da reunião (com a data da reunião marcada, vira o prazo do passo)
  goal?: string
  text?: string         // mensagem ou script (com os campos entre colchetes)
}

export interface StagePlaybook { summary: string; tips?: string[]; steps: PlaybookStep[]; extras?: PlaybookStep[]; doneHint: string }

const COMPANY = 'OWL'

export const CALL_TIPS = [
  'Ligue posturado, com energia e olhando pra frente. O único que tem direito de estar desanimado é o prospect.',
  'A ligação não deve passar de 10 minutos (ideal 8 a 10).',
  'Fale pausadamente e iguale o tom e o ritmo de fala do profissional ou do gestor.',
  'Clínica atende com hora marcada: evite o meio de um atendimento. Priorize 8h às 9h, 12h às 14h (intervalo) ou fim da tarde, e pergunte à recepção qual é o melhor intervalo entre pacientes.',
  'O objetivo é agendar uma reunião, NÃO vender neste primeiro contato.',
  'Não agende reunião com quem não decide. Confirme se fala com o sócio, o profissional dono da clínica ou o gerente administrativo.',
  'Venda benefício pra clínica (agenda cheia, mais pacientes, autoridade), não característica do serviço. Fale de resultado, não de processo.',
  'Mostre que a gente conhece as regras do conselho (CFM, CFO, CRBM...). É um medo comum de quem tem clínica.',
]

const GATEKEEPER_PASSIVA = `Olá, aqui é o [SEU NOME] da ${COMPANY}, com quem eu falo?

Oi [NOME GATEKEEPER], tudo certo? Veja se consegue me ajudar. Estou tentando falar com o responsável pela clínica, o(a) [NOME]. Cheguei a mandar uma mensagem no WhatsApp, mas imagino que no meio dos atendimentos não deu pra ver. Você consegue me passar com ele(a) ou me dizer o melhor horário, entre um paciente e outro?`

const GATEKEEPER_DIRETA = `Olá, aqui é o [SEU NOME] da ${COMPANY}. Me passa com o(a) [NOME], por favor.
Ele(a) sabe do que se trata, já estou em contato pelo WhatsApp.`

const CALL_SCRIPT = `INTRODUÇÃO (30s)
Fala [NOME], tudo certo? Aqui é o [SEU NOME] da ${COMPANY}.
Cheguei a te mandar uma mensagem no WhatsApp esses dias, não sei se você viu no meio dos atendimentos.
Sei que te peguei de surpresa, mas precisava bater um papo rápido de no máximo 5 minutos. Agora são [HORÁRIO], no máximo [HORÁRIO+5] eu já te libero pro próximo paciente.

DOR + VALOR (60-90s)
Vou ser breve como prometi. A gente é especializado em marketing pra clínicas de saúde e estética aqui da Barra e região.
E o que a gente percebe conversando com donos de clínica é que grande parte enfrenta três situações parecidas: agenda com horários vagos em alguns dias, Instagram que não transmite a qualidade da clínica e não gera agendamento, e dependência de indicação e convênio enquanto o concorrente aparece mais no digital.
Ajudamos clínicas como [CASE 1] e [CASE 2] a transformar o Instagram em avaliação e agendamento, e não só curtida, sempre dentro das regras do conselho.
Pelo que vi, sua clínica tem o perfil parecido com as que a gente consegue ajudar. Posso te fazer 3 perguntas rápidas sem passar dos 5 minutos?

QUALIFICAÇÃO (60-90s)
Hoje, como está a agenda da clínica? Tem algum dia, período ou procedimento que você sente que poderia estar mais cheio?
Quem cuida do Instagram e das redes hoje? É você mesmo, alguém da equipe ou alguma agência?
Você já chegou a investir em marketing ou agência antes? Como foi essa experiência e o que você sentiu que faltou?

CONVITE (30s)
[NOME], pelo que você me falou, sua clínica tem bastante a ver com as que a gente consegue ajudar de verdade.
Como eu pedi só 5 minutos e não quero atrasar seus atendimentos, quero te fazer um convite. Marcar um bate papo de 20 minutos pra te mostrar alguns cases de clínicas que a gente atende e como daria pra aplicar aí na sua. Sem compromisso nenhum.
Como está sua agenda, amanhã ou [DIA], num intervalo entre pacientes?

CONFIRMAÇÃO (15s)
Combinado então. Vou te mandar a confirmação agora pelo WhatsApp com o dia e horário.
Se aparecer algum imprevisto na agenda, me avisa com antecedência que a gente remarca tranquilo. Um abraço, [NOME], nos falamos lá.`

export const OUTBOUND_PLAYBOOK: Record<string, StagePlaybook> = {
  entrada: {
    summary: 'Lead novo na lista. Prepare antes de começar a cadência. Quando estiver pronto, mova para "Tentando contato".',
    doneHint: 'Lead preparado. Mova para "Tentando contato" para começar a cadência.',
    steps: [
      { day: 0, channel: 'acao', title: 'Preparar o lead', text: 'Confirme o nome do dono da clínica ou do gerente administrativo (decisor), o WhatsApp e o Instagram. Veja a especialidade, os procedimentos que mais divulgam e como está o perfil (atualizado? transmite confiança? gera agendamento?). Isso vira assunto na ligação.' },
    ],
  },
  tentando: {
    summary: 'Cadência de uma semana (dias úteis): mensagem, ligação, follow-up, ligação, ligação e despedida. Faça um passo por vez e conclua pra liberar o próximo. Conseguiu falar com alguém? Mova para "Contato realizado".',
    doneHint: 'Cadência da semana terminou. Se não houve resposta, marque como "Perdido" ou recomece mais pra frente.',
    tips: CALL_TIPS,
    steps: [
      { day: 0, channel: 'whatsapp', title: 'Mensagem de introdução', text: `Oi [NOME], tudo bem? Aqui é o [SEU NOME] da ${COMPANY}.
A gente é especializado em marketing pra clínicas de saúde e estética aqui da Barra e região, e ajuda clínicas a transformar o Instagram em avaliação e agendamento, não só curtida.
Vi que sua clínica tem o perfil parecido com os cases que a gente já atende.
Consegue um bate papo rápido de 15 minutos essa semana? Prometo ser direto.` },
      { day: 1, channel: 'ligacao', title: 'Ligação', goal: 'Falar com o dono ou gerente e marcar a reunião. Tente de manhã e, se não der, à tarde. Se cair na recepção, use o script de quem atende.', text: CALL_SCRIPT },
      { day: 2, channel: 'whatsapp', title: 'Follow-up', text: `[NOME], tudo certo?
Te mandei uma mensagem no começo da semana e tentei te ligar também, mas sei que a agenda de atendimentos não dá trégua.
Só pra você ter ideia, a maioria das clínicas que a gente atende tinha horários vagos em alguns dias da semana antes de ajustar a presença no digital.
Você chegou a ver minha mensagem?` },
      { day: 3, channel: 'ligacao', title: 'Ligação', goal: 'Tente de manhã e, se não der, à tarde.', text: CALL_SCRIPT },
      { day: 4, channel: 'ligacao', title: 'Ligação (manhã)', text: CALL_SCRIPT },
      { day: 4, channel: 'whatsapp', title: 'Mensagem de despedida (break up)', goal: 'No fim do dia.', text: `[NOME], essa é minha última mensagem sobre isso.
Tentei contato essa semana porque sua clínica tem um perfil muito parecido com as que a gente já ajudou a encher a agenda e transformar o digital em paciente de verdade.
Se fizer sentido, me responde aqui que eu organizo um bate papo rápido. Sem compromisso.
Se o momento não for agora, sem problema. Fica à vontade pra me chamar quando precisar.` },
    ],
    extras: [
      { channel: 'ligacao', title: 'Se atender a recepção (abordagem passiva)', text: GATEKEEPER_PASSIVA },
      { channel: 'ligacao', title: 'Se atender a recepção (abordagem direta)', text: GATEKEEPER_DIRETA },
    ],
  },
  contato_empresa: {
    summary: 'Você falou com a clínica (normalmente a recepção), mas ainda não com quem decide. Saia de cada ligação com 2 informações: o melhor dia e o melhor horário pra falar com o dono ou gerente. Anote nas observações.',
    doneHint: 'Falou com o decisor? Mova para "Contato realizado com o decisor".',
    tips: CALL_TIPS,
    steps: [
      { day: 0, channel: 'ligacao', title: 'Descobrir o melhor horário do decisor', goal: 'Sair da ligação com o dia e o horário pra falar com o dono ou gerente.', text: GATEKEEPER_PASSIVA },
      { day: 1, channel: 'ligacao', title: 'Ligar para o decisor no horário combinado', text: CALL_SCRIPT },
    ],
    extras: [
      { channel: 'ligacao', title: 'Quem atende (abordagem direta)', text: GATEKEEPER_DIRETA },
    ],
  },
  contato_decisor: {
    summary: 'Você já falou com o dono ou gerente. Objetivo agora: marcar a reunião de 20 minutos. Marcou? Mova para "Reunião agendada" e anote a dor que ele contou.',
    doneHint: 'Reunião marcada? Mova para "Reunião agendada".',
    tips: CALL_TIPS,
    steps: [
      { day: 0, channel: 'ligacao', title: 'Script de ligação', goal: 'Agendar a reunião, não vender. Ligação de 8 a 10 min.', text: CALL_SCRIPT },
    ],
  },
  reuniao_agendada: {
    summary: 'Reunião marcada. Agora é garantir que ele apareça: 5 contatos até a reunião. Anote a dor que ele contou nas observações, ela entra nas mensagens.',
    doneHint: 'Todos os lembretes enviados. Fez a reunião? Clique em "Ganho" e o lead vai para a Negociação. Não rolou? "Perdido".',
    steps: [
      { day: 0, when: 'Logo após agendar (até 5 min)', channel: 'whatsapp', title: 'Confirmação pós-agendamento', goal: 'Formalizar o compromisso e apresentar o especialista.', text: `Oi [NOME DO LEAD]!
Passando para confirmar seu bate papo com nosso especialista [NOME DO ESPECIALISTA].
Escolhi essa pessoa pelo conhecimento que ela tem em clínicas como a sua e, principalmente, por já ter ajudado outras clínicas a resolverem questões como [DOR CAPTURADA], transformando o digital em avaliações e agendamentos de verdade.
Seu bate papo ficou marcado para [DATA], às [HORÁRIO].
Link da reunião: [LINK]
Me confirma aqui que você recebeu? Qualquer dúvida, estou por aqui!` },
      { when: '48h antes da reunião', before: 48, channel: 'whatsapp', title: 'Aquecimento', goal: 'Reativar a atenção e reforçar data e horário.', text: `Oi [NOME DO LEAD], tudo certo?
Passando só para lembrar que seu bate papo com a ${COMPANY} está marcado para [DATA], às [HORÁRIO], e acontece daqui a 2 dias.
Nosso especialista vai te ajudar com direcionamentos sobre [DOR CAPTURADA]. Vale muito a pena estar num local tranquilo, com a câmera ligada, de preferência fora do horário de atendimento.
A maioria dos donos de clínica que passam por essa conversa saem com um caminho claro para atrair mais pacientes pelo digital, sem depender só de indicação e convênio.
Qualquer dúvida, estou por aqui. Me confirma que está tudo certo para [DATA]?` },
      { when: '24h antes da reunião', before: 24, channel: 'whatsapp', title: 'Lembrete', goal: 'Último lembrete antes do dia, pedindo confirmação.', text: `Oi [NOME DO LEAD]!
Passando para te lembrar do bate papo que você tem marcado com a ${COMPANY} amanhã, às [HORÁRIO].
Grande parte das clínicas que conversamos passam pela dificuldade de [DOR CAPTURADA], e tenho certeza que você vai sair dessa conversa com um plano personalizado para resolver isso de verdade.
Link da reunião: [LINK]
Até amanhã!` },
      { when: 'No dia da reunião, às 9h', before: 0, channel: 'ligacao', title: 'Ligação de confirmação', goal: 'Confirmar presença por voz, câmera ligada e local tranquilo.', text: `Oi, é o(a) [NOME DO LEAD]? Aqui é o [SEU NOME], da ${COMPANY}. Tudo certo por aí?
Estou te ligando rapidinho só para deixar tudo certo para nossa conversa de hoje, às [HORÁRIO].
Vai ser com o [NOME DO ESPECIALISTA], que é quem cuida dos casos mais parecidos com o seu aqui dentro, por isso ele foi escalado para esse bate papo contigo.
Não é apresentação nem proposta. A ideia é olhar com lupa o que está travando a sua clínica hoje e desenhar junto um caminho prático para atrair mais pacientes pelo digital.
Só peço que você esteja num lugar mais tranquilo, sem paciente marcado no horário, e com a câmera ligada, porque isso muda totalmente a qualidade da conversa.
Posso confirmar aqui com o especialista que você estará presente às [HORÁRIO]?` },
      { when: '1h antes da reunião', before: 1, channel: 'whatsapp', title: 'Última milha', goal: 'Mandar o link e facilitar a entrada na call.', text: `Oi [NOME DO LEAD], tudo certo?
Só para reforçar: seu bate papo com a ${COMPANY} acontece em uma hora e estamos prontos para ter uma conversa valiosa.
Nos últimos meses, mais de [NÚMERO] clínicas com desafios parecidos com o seu saíram dessa conversa com um plano claro para atrair mais pacientes, preencher os horários vagos e transformar o digital em resultado de verdade.
Link da reunião: [LINK]
Até já!` },
    ],
  },
}

// ── Inbound: o lead preencheu o formulário. Cadência de 5 dias úteis, um passo por vez ──
const INBOUND_CALL = `Oi, [NOME]? Aqui é o [SEU NOME], da ${COMPANY}. Tudo bem?
Você preencheu nosso formulário pedindo um contato sobre o marketing da clínica, e eu fiquei responsável por falar com você. Tem 5 minutinhos agora?

Pra eu entender melhor:
1. O que te fez procurar a gente agora? (agenda vazia em algum período, Instagram parado, lançamento de procedimento...)
2. Quem cuida das redes hoje?
3. Já investiu em marketing ou agência antes? Como foi?

Pelo que você me contou, faz muito sentido a gente conversar com calma. São 20 minutos, eu te mostro clínicas parecidas que a gente atende e o que daria pra fazer aí.
Fica melhor amanhã ou [DIA], entre um paciente e outro?`

const INBOUND_PLAYBOOK: StagePlaybook = {
  summary: 'Lead que chegou pelo formulário: está quente. Quanto mais rápido o primeiro contato, maior a chance. Conseguiu falar? Mova para "Contato realizado". Marcou a reunião? "Reunião agendada".',
  doneHint: 'Cadência terminada sem resposta. Marque como "Perdido" (Sem resposta) ou deixe para tentar de novo depois.',
  steps: [
    { day: 0, channel: 'ligacao', title: 'Dia 1 · Ligação 1', goal: 'Ligue em até 5 minutos depois que o formulário chegar.', text: INBOUND_CALL },
    { day: 0, channel: 'ligacao', title: 'Dia 1 · Ligação pelo WhatsApp', goal: 'Não atendeu no telefone? Tente a chamada de voz do WhatsApp.', text: INBOUND_CALL },
    { day: 0, channel: 'whatsapp', title: 'Dia 1 · Mensagem 1', text: `Oi [NOME], tudo bem? Aqui é o [SEU NOME], da ${COMPANY}.
Vi que você preencheu nosso formulário sobre o marketing da clínica. Tentei te ligar agora, imagino que esteja em atendimento.
Qual o melhor horário pra gente conversar 5 minutinhos?` },
    { day: 1, channel: 'ligacao', title: 'Dia 2 · Ligação 2', text: INBOUND_CALL },
    { day: 1, channel: 'whatsapp', title: 'Dia 2 · Mensagem 2', text: `[NOME], tudo certo? Separei aqui 2 exemplos de clínicas parecidas com a sua que a gente ajudou a encher a agenda pelo Instagram.
Posso te mandar e a gente conversa rapidinho sobre o que daria pra fazer aí?` },
    { day: 2, channel: 'ligacao', title: 'Dia 3 · Ligação 3', text: INBOUND_CALL },
    { day: 2, channel: 'ligacao', title: 'Dia 3 · Ligação pelo WhatsApp', text: INBOUND_CALL },
    { day: 3, channel: 'ligacao', title: 'Dia 4 · Ligação 4', text: INBOUND_CALL },
    { day: 3, channel: 'whatsapp', title: 'Dia 4 · Mensagem 3', text: `Oi [NOME]! Sei que a rotina da clínica é corrida.
Me fala só um horário bom pra você essa semana que eu me encaixo, são 20 minutos.` },
    { day: 4, channel: 'ligacao', title: 'Dia 5 · Ligação 5', text: INBOUND_CALL },
    { day: 4, channel: 'whatsapp', title: 'Dia 5 · Mensagem 4 (despedida)', text: `[NOME], essa é minha última mensagem por aqui pra não te incomodar.
Se em algum momento fizer sentido falar sobre atrair mais pacientes pelo digital, é só me chamar que eu retomo na hora. Sucesso com a clínica!` },
  ],
}

// ── Social Selling: relacionamento no Instagram antes de qualquer proposta ──
const SOCIAL_PLAYBOOK: StagePlaybook = {
  summary: 'Aqueça antes de abordar: interaja com o perfil por alguns dias e só depois mande a primeira mensagem, sem vender. Respondeu? Mova para "Contato realizado".',
  doneHint: 'Aquecimento feito e primeira mensagem enviada. Se ele responder, mova para "Contato realizado".',
  steps: [
    { day: 0, channel: 'acao', title: 'Seguir e curtir 3 posts', text: 'Siga o perfil da clínica e do profissional, curta 3 posts recentes. Anote nas observações a especialidade e os procedimentos que mais aparecem.' },
    { day: 1, channel: 'acao', title: 'Responder um story', text: 'Responda um story com algo genuíno (elogio a um resultado, pergunta sobre o procedimento). Nada de proposta.' },
    { day: 2, channel: 'acao', title: 'Comentar um post', text: 'Deixe um comentário que agregue (não só emoji) num post recente.' },
    { day: 3, channel: 'acao', title: 'Primeira mensagem no direct', goal: 'Mande pelo direct do Instagram. Abra conversa, não venda.', text: `Oi [NOME]! Tenho acompanhado o trabalho de vocês aqui, muito bacana o cuidado com os pacientes.
Sou o [SEU NOME], da ${COMPANY}, a gente trabalha com marketing pra clínicas aqui da região. Posso te mandar uma ideia rápida que vi pro perfil de vocês?` },
  ],
}

const SOCIAL_CONVERSA: StagePlaybook = {
  summary: 'A conversa já rendeu. Hora de propor a reunião, ligando ao que ele contou.',
  doneHint: 'Convite feito. Marcou? Mova para "Reunião agendada".',
  steps: [
    { day: 0, channel: 'whatsapp', title: 'Convite para a reunião', text: `[NOME], pelo que você me contou, acho que dá pra ajudar bastante a clínica.
Que tal 20 minutos essa semana? Te mostro o que fizemos com clínicas parecidas e o que faria sentido aí. Fica melhor amanhã ou [DIA]?` },
  ],
}

// ── Indicações: cite quem indicou logo na primeira mensagem ──
const INDICACAO_PLAYBOOK: StagePlaybook = {
  summary: 'Lead indicado já chega com confiança. Cite quem indicou e vá direto para o convite da reunião.',
  doneHint: 'Contato feito. Conseguiu falar? Mova para "Contato realizado".',
  steps: [
    { day: 0, channel: 'whatsapp', title: 'Mensagem citando a indicação', text: `Oi [NOME], tudo bem? Aqui é o [SEU NOME], da ${COMPANY}.
O(a) [QUEM INDICOU] me passou seu contato e falou muito bem da clínica. A gente cuida do marketing de clínicas aqui da região e ele(a) achou que faria sentido a gente conversar.
Tem 20 minutos essa semana pra eu te mostrar como trabalhamos?` },
    { day: 1, channel: 'ligacao', title: 'Ligação', text: INBOUND_CALL },
  ],
}

// Cada etapa com roteiro (a chave é a etapa; as etapas são únicas entre os funis)
Object.assign(OUTBOUND_PLAYBOOK, {
  qualificado: INBOUND_PLAYBOOK,
  in_reuniao: OUTBOUND_PLAYBOOK.reuniao_agendada,
  mql: SOCIAL_PLAYBOOK,
  so_conversa: SOCIAL_CONVERSA,
  so_reuniao: OUTBOUND_PLAYBOOK.reuniao_agendada,
  ind_novo: INDICACAO_PLAYBOOK,
  ind_reuniao: OUTBOUND_PLAYBOOK.reuniao_agendada,
})

// Troca os campos conhecidos pelo nome do contato e de quem está usando
export function fillScript(text: string, contactName: string | null, myName: string): string {
  const first = contactName?.trim().split(' ')[0]
  let out = text
  if (first) out = out.replaceAll('[NOME DO LEAD]', first).replaceAll('[NOME]', first)
  if (myName) out = out.replaceAll('[SEU NOME]', myName)
  return out
}

// ── Datas da cadência (dias úteis, seg a sex) ──
export const localToday = () => new Date().toLocaleDateString('sv-SE') // yyyy-mm-dd no fuso do aparelho

export function addBusinessDays(date: string, n: number): string {
  const d = new Date(date + 'T12:00:00')
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1) // começou no fim de semana: conta da segunda
  let left = n
  while (left > 0) {
    d.setDate(d.getDate() + 1)
    if (d.getDay() !== 0 && d.getDay() !== 6) left--
  }
  return d.toLocaleDateString('sv-SE')
}

const WEEKDAY = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sáb']
export function dueLabel(due: string, today = localToday()): string {
  if (due === today) return 'hoje'
  if (due === addDays(today, 1)) return 'amanhã'
  if (due === addDays(today, -1)) return 'ontem'
  const d = new Date(due + 'T12:00:00')
  return `${WEEKDAY[d.getDay()]} ${due.slice(8, 10)}/${due.slice(5, 7)}`
}
function addDays(date: string, n: number) {
  const d = new Date(date + 'T12:00:00'); d.setDate(d.getDate() + n); return d.toLocaleDateString('sv-SE')
}

// Passo atual do lead na cadência do estágio, com prazo
// Dia (yyyy-mm-dd, horário de Brasília) que cai X horas antes da reunião
export function dayBeforeMeeting(meetingAt: string, hours: number): string {
  return new Date(new Date(meetingAt).getTime() - hours * 3600000).toLocaleDateString('en-CA', { timeZone: 'America/Sao_Paulo' })
}

export function currentStep(stage: string, step: number | null | undefined, startedAt: string | null | undefined, meetingAt?: string | null, today = localToday()) {
  const pb = OUTBOUND_PLAYBOOK[stage]
  if (!pb) return null
  const idx = Math.max(0, step ?? 0)
  const s = pb.steps[idx]
  if (!s) return { done: true as const, idx, total: pb.steps.length }
  const due = s.before !== undefined && meetingAt ? dayBeforeMeeting(meetingAt, s.before)
    : s.day !== undefined && startedAt ? addBusinessDays(startedAt, s.day) : null
  return { done: false as const, idx, total: pb.steps.length, step: s, due, late: !!due && due < today }
}
