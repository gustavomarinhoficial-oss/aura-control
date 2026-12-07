// Roteiro do Outbound (prospecção ativa): o que fazer em cada estágio, com as mensagens e scripts
// prontos. Baseado nos scripts de prospecção e lembretes de reunião (nicho restaurante, canal WhatsApp).
// [NOME] / [NOME DO LEAD] viram o nome do contato e [SEU NOME] o nome de quem está usando o Hub.
// Os outros campos entre colchetes ([CASE 1], [DOR CAPTURADA], [LINK]...) são pra completar na hora.

export type StepChannel = 'whatsapp' | 'ligacao' | 'acao'

export interface PlaybookStep {
  when: string          // quando fazer
  channel: StepChannel
  title: string
  goal?: string
  text?: string         // mensagem ou script (com os campos entre colchetes)
}

export interface StagePlaybook { summary: string; tips?: string[]; steps: PlaybookStep[] }

const COMPANY = 'OWL'

export const CALL_TIPS = [
  'Ligue posturado, com energia e olhando pra frente. O único que tem direito de estar desanimado é o prospect.',
  'A ligação não deve passar de 10 minutos (ideal 8 a 10).',
  'Fale pausadamente e iguale o tom e o ritmo de fala do dono ou gerente.',
  'Evite ligar entre 11h30 e 13h30 (pico do almoço). Priorize 9h às 11h e 14h às 16h.',
  'O objetivo é agendar uma reunião, NÃO vender neste primeiro contato.',
  'Não agende reunião com quem não decide. Confirme se fala com o sócio, dono ou gerente responsável.',
  'Venda benefício pro restaurante, não característica do serviço. Fale de resultado, não de processo.',
]

const GATEKEEPER_PASSIVA = `Olá, aqui é o [SEU NOME] da ${COMPANY}, com quem eu falo?

Oi [NOME GATEKEEPER], tudo certo? Veja se consegue me ajudar. Estou tentando falar com o responsável pelo restaurante, o [NOME]. Cheguei a mandar uma mensagem pra ele no WhatsApp, mas acho que ele não viu no meio da correria. Você consegue me passar com ele ou me dizer o melhor horário?`

const GATEKEEPER_DIRETA = `Olá, aqui é o [SEU NOME] da ${COMPANY}. Me passa com o [NOME] por favor.
Ele sabe do que se trata, já estou em contato com ele pelo WhatsApp.`

const CALL_SCRIPT = `INTRODUÇÃO (30s)
Fala [NOME], tudo certo? Aqui é o [SEU NOME] da ${COMPANY}.
Cheguei a te mandar uma mensagem no WhatsApp esses dias, não sei se você viu no meio da correria do restaurante.
Sei que te peguei de surpresa, mas precisava bater um papo rápido de no máximo 5 minutos. Agora são [HORÁRIO], no máximo [HORÁRIO+5] eu já te libero pra tocar a operação.

DOR + VALOR (60-90s)
Vou ser breve como prometi. A gente é especializado em marketing pra restaurante.
E o que a gente percebe conversando com donos de restaurante é que grande parte enfrenta três situações parecidas: o Instagram fraco ou desatualizado que não valoriza a comida e o ambiente, dificuldade de atrair cliente novo pelo digital, e concorrente aparecendo mais mesmo tendo um restaurante igual ou pior.
Ajudamos restaurantes como [CASE 1] e [CASE 2] a transformar o Instagram em visita, pedido e reserva, e não só curtida.
Pelo que vi, seu restaurante tem o perfil parecido com os que a gente consegue ajudar. Posso te fazer 3 perguntas rápidas sem passar dos 5 minutos?

QUALIFICAÇÃO (60-90s)
Hoje, como está o movimento do restaurante durante a semana? Tem algum dia ou horário que você sente que poderia estar mais cheio?
Quem cuida do Instagram e das redes hoje? É você mesmo, alguém da equipe ou alguma agência?
Você já chegou a investir em marketing ou agência antes? Como foi essa experiência e o que você sentiu que faltou?

CONVITE (30s)
[NOME], pelo que você me falou, seu restaurante tem bastante a ver com os negócios que a gente consegue ajudar de verdade.
Como eu pedi só 5 minutos e não quero tomar seu tempo, quero te fazer um convite. Marcar um bate papo de 20 minutos pra te mostrar alguns cases de restaurantes que a gente atende e como daria pra aplicar aí no seu. Sem compromisso nenhum.
Como está sua agenda, amanhã ou [DIA] na parte da tarde, lá pelas 15h?

CONFIRMAÇÃO (15s)
Combinado então. Vou te mandar a confirmação agora pelo WhatsApp com o dia e horário.
Se aparecer algum imprevisto na operação, me avisa com antecedência que a gente remarca tranquilo. Um abraço, [NOME], nos falamos lá.`

export const OUTBOUND_PLAYBOOK: Record<string, StagePlaybook> = {
  entrada: {
    summary: 'Lead novo na lista. Antes de começar a cadência, confira se tem o WhatsApp e o nome do dono ou gerente. Quando for começar, mova para "Tentando contato".',
    steps: [
      { when: 'Antes de começar', channel: 'acao', title: 'Preparar o lead', text: 'Confirme o nome do dono/gerente (decisor), o WhatsApp e o Instagram do restaurante. Dê uma olhada no Instagram pra ter o que comentar na ligação.' },
    ],
  },
  tentando: {
    summary: 'Cadência de uma semana: mensagem na segunda, ligações na terça, quinta e sexta, follow-up na quarta e mensagem de despedida na sexta no fim do dia. Conseguiu falar com alguém? Mova para "Contato realizado".',
    tips: CALL_TIPS,
    steps: [
      { when: 'Segunda', channel: 'whatsapp', title: 'Mensagem de introdução', text: `Fala [NOME], tudo bem? Aqui é o [SEU NOME] da ${COMPANY}.
A gente é especializado em marketing pra restaurante e ajuda donos a transformar o Instagram em visita, pedido e reserva, não só curtida.
Vi que seu restaurante tem o perfil parecido com os cases que a gente já atende.
Consegue um bate papo rápido de 15 minutos essa semana? Prometo ser direto.` },
      { when: 'Terça (manhã e tarde)', channel: 'ligacao', title: 'Ligação', goal: 'Falar com o dono/gerente e marcar a reunião. Se cair com outra pessoa, use o script de quem atende.', text: CALL_SCRIPT },
      { when: 'Quarta', channel: 'whatsapp', title: 'Follow-up', text: `[NOME], tudo certo?
Te mandei uma mensagem no começo da semana e tentei te ligar também, mas sei que a correria do restaurante não dá trégua.
Só pra você ter ideia, a maioria dos restaurantes que a gente atende estava com movimento abaixo do esperado em alguns dias antes de ajustar a presença no digital.
Você chegou a ver minha mensagem?` },
      { when: 'Quinta (manhã e tarde)', channel: 'ligacao', title: 'Ligação', text: CALL_SCRIPT },
      { when: 'Sexta (manhã)', channel: 'ligacao', title: 'Ligação', text: CALL_SCRIPT },
      { when: 'Sexta (final do dia)', channel: 'whatsapp', title: 'Mensagem de despedida (break up)', text: `[NOME], essa é minha última mensagem sobre isso.
Tentei contato essa semana porque seu restaurante tem um perfil muito parecido com os que a gente já ajudou a lotar mais dias e transformar o digital em cliente de verdade.
Se fizer sentido, me responde aqui que eu organizo um bate papo rápido. Sem compromisso.
Se o momento não for agora, sem problema. Fica à vontade pra me chamar quando precisar.` },
      { when: 'Se atender outra pessoa', channel: 'ligacao', title: 'Quem atende (abordagem passiva)', text: GATEKEEPER_PASSIVA },
      { when: 'Se atender outra pessoa', channel: 'ligacao', title: 'Quem atende (abordagem direta)', text: GATEKEEPER_DIRETA },
    ],
  },
  contato_empresa: {
    summary: 'Você falou com o restaurante, mas ainda não com quem decide. Saia de cada ligação com 2 informações: o melhor dia e o melhor horário pra falar com o dono ou gerente (evite o almoço). Anote nas observações e ligue de novo nesse horário.',
    tips: CALL_TIPS,
    steps: [
      { when: 'Na ligação', channel: 'ligacao', title: 'Quem atende (abordagem passiva)', text: GATEKEEPER_PASSIVA },
      { when: 'Na ligação', channel: 'ligacao', title: 'Quem atende (abordagem direta)', text: GATEKEEPER_DIRETA },
      { when: 'No horário que te passaram', channel: 'ligacao', title: 'Ligar para o decisor', text: CALL_SCRIPT },
    ],
  },
  contato_decisor: {
    summary: 'Você já falou com o dono/gerente. Objetivo agora: marcar a reunião de 20 minutos. Use o script de ligação (dor, qualificação e convite). Marcou? Mova para "Reunião agendada" e anote a dor que ele contou.',
    tips: CALL_TIPS,
    steps: [
      { when: 'Ligação (8 a 10 min)', channel: 'ligacao', title: 'Script de ligação', goal: 'Agendar a reunião, não vender.', text: CALL_SCRIPT },
    ],
  },
  reuniao_agendada: {
    summary: 'Reunião marcada. Agora é garantir que ele apareça: 5 contatos até a reunião. Anote a dor que ele contou nas observações, ela entra nas mensagens.',
    steps: [
      { when: 'Logo após agendar (até 5 min)', channel: 'whatsapp', title: 'Confirmação pós-agendamento', goal: 'Formalizar o compromisso e apresentar o especialista.', text: `Oi [NOME DO LEAD]!
Passando para confirmar seu bate papo com nosso especialista [NOME DO ESPECIALISTA].
Escolhi essa pessoa pelo conhecimento que ela tem em restaurantes como o seu e, principalmente, por já ter ajudado outros donos a resolverem questões como [DOR CAPTURADA], transformando o digital em visitas, pedidos e reservas de verdade.
Seu bate papo ficou marcado para [DATA], às [HORÁRIO].
Link da reunião: [LINK]
Me confirma aqui que você recebeu? Qualquer dúvida, estou por aqui!` },
      { when: '48h antes', channel: 'whatsapp', title: 'Aquecimento', goal: 'Reativar a atenção e reforçar data e horário.', text: `Oi [NOME DO LEAD], tudo certo?
Passando só para lembrar que seu bate papo com a ${COMPANY} está marcado para [DATA], às [HORÁRIO], e acontece daqui a 2 dias.
Nosso especialista vai te ajudar com direcionamentos sobre [DOR CAPTURADA]. Vale muito a pena estar num local tranquilo, com a câmera ligada e preparado para aproveitar ao máximo.
A maioria dos donos de restaurante que passam por essa conversa saem com um caminho claro para atrair mais clientes pelo digital, sem depender só do boca a boca.
Qualquer dúvida, estou por aqui. Me confirma que está tudo certo para [DATA]?` },
      { when: '24h antes', channel: 'whatsapp', title: 'Lembrete', goal: 'Último lembrete antes do dia, pedindo confirmação.', text: `Oi [NOME DO LEAD]!
Passando para te lembrar do bate papo que você tem marcado com a ${COMPANY} amanhã, às [HORÁRIO].
Grande parte dos restaurantes que conversamos passam pela dificuldade de [DOR CAPTURADA], e tenho certeza que você vai sair dessa conversa com um plano personalizado para resolver isso de verdade.
Link da reunião: [LINK]
Até amanhã!` },
      { when: 'No dia, às 9h', channel: 'ligacao', title: 'Ligação de confirmação', goal: 'Confirmar presença por voz, câmera ligada e local tranquilo.', text: `Oi, é o [NOME DO LEAD]? Aqui é o [SEU NOME], da ${COMPANY}. Tudo certo por aí?
Estou te ligando rapidinho só para deixar tudo certo para nossa conversa de hoje, às [HORÁRIO].
Vai ser com o [NOME DO ESPECIALISTA], que é quem cuida dos casos mais parecidos com o seu aqui dentro, por isso ele foi escalado para esse bate papo contigo.
Não é apresentação nem proposta. A ideia é olhar com lupa o que está travando o seu restaurante hoje e desenhar junto um caminho prático para atrair mais clientes pelo digital.
Só peço que você esteja num lugar mais tranquilo e com a câmera ligada, porque isso muda totalmente a qualidade da conversa.
Posso confirmar aqui com o especialista que você estará presente às [HORÁRIO]?` },
      { when: '1h antes', channel: 'whatsapp', title: 'Última milha', goal: 'Mandar o link e facilitar a entrada na call.', text: `Fala [NOME DO LEAD], tudo certo?
Só para reforçar: seu bate papo com a ${COMPANY} acontece em uma hora e estamos prontos para ter uma conversa valiosa.
Nos últimos meses, mais de [NÚMERO] restaurantes com desafios parecidos com o seu saíram dessa conversa com um plano claro para atrair mais clientes, lotar mais dias da semana e transformar o digital em resultado de verdade.
Link da reunião: [LINK]
Até já!` },
    ],
  },
}

// Troca os campos conhecidos pelo nome do contato e de quem está usando
export function fillScript(text: string, contactName: string | null, myName: string): string {
  const first = contactName?.trim().split(' ')[0]
  let out = text
  if (first) out = out.replaceAll('[NOME DO LEAD]', first).replaceAll('[NOME]', first)
  if (myName) out = out.replaceAll('[SEU NOME]', myName)
  return out
}
