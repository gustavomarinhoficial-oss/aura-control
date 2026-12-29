import {
  Crown, PiggyBank, BadgeDollarSign, Briefcase, Landmark, Home, Laptop, Megaphone, User, UtensilsCrossed,
  Car, Repeat, Wrench, Tag, Clapperboard, Palette, Camera, PenLine, Smartphone, Wifi, Zap, Droplets,
  CreditCard, GraduationCap, Plane, Fuel, ParkingCircle, Music, Bot, Cloud, Mic, type LucideIcon,
} from 'lucide-react'

const BY_CATEGORY: Record<string, LucideIcon> = {
  prolabore: Crown, aplicacao: PiggyBank, salario: BadgeDollarSign, freelancer: Briefcase, impostos: Landmark,
  aluguel: Home, software: Laptop, marketing: Megaphone, pessoal: User, comida: UtensilsCrossed,
  transporte: Car, assinaturas: Repeat, reinvestimento: Wrench, outro: Tag,
}

// Palavra na descrição vence a categoria (ex.: "Editor de vídeo" → claquete)
const BY_WORD: [RegExp, LucideIcon][] = [
  [/edi(tor|ção|cao)|v[íi]deo|reels|motion/i, Clapperboard],
  [/design|arte|identidade/i, Palette],
  [/foto|filmagem|capta[çc][ãa]o/i, Camera],
  [/copy|reda[çc]|roteir/i, PenLine],
  [/social ?media|celular|chip|tim|vivo|claro/i, Smartphone],
  [/internet|wi-?fi|fibra/i, Wifi],
  [/luz|energia|enel|light/i, Zap],
  [/[áa]gua|cedae/i, Droplets],
  [/cart[ãa]o|nubank|inter|mercado pago/i, CreditCard],
  [/curso|mentoria|faculdade/i, GraduationCap],
  [/passagem|viagem|hotel/i, Plane],
  [/combust|gasolina|posto/i, Fuel],
  [/estacionamento/i, ParkingCircle],
  [/uber|99|t[áa]xi/i, Car],
  [/spotify|m[úu]sica/i, Music],
  [/chatgpt|openai|claude|anthropic|\bia\b|midjourney/i, Bot],
  [/google|drive|icloud|dropbox|vercel|supabase|hospedagem/i, Cloud],
  [/podcast|microfone/i, Mic],
]

export function expenseIcon(category: string, description = ''): LucideIcon {
  for (const [re, icon] of BY_WORD) if (re.test(description)) return icon
  return BY_CATEGORY[category] ?? Tag
}

// Acha a pessoa da equipe pelo nome na descrição ("Salário Júlia") quando não foi ligada na mão
const norm = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
export function memberFor<M extends { id: string; name: string }>(e: { member_id?: string | null; description: string }, members: M[]): M | undefined {
  if (e.member_id) return members.find(m => m.id === e.member_id)
  const d = ` ${norm(e.description)} `
  return members.find(m => {
    const first = norm(m.name.split(' ')[0])
    return first.length >= 3 && new RegExp(`[^a-z]${first}[^a-z]`).test(d)
  })
}
