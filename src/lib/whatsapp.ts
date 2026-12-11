import { APP_TIMEZONE } from './env'
import { formatLongDate, formatTime } from './format'
import { addDays, dateInTz } from './shared'

/** Link do WhatsApp com a mensagem de cancelamento pronta (dia, hora, serviços e link para remarcar). */
export function cancelWhatsappUrl(a: {
  starts_at: string
  customer: { name: string; phone: string } | null
  appointment_services: { service_name: string }[]
}): string | null {
  if (!a.customer?.phone) return null
  const first = a.customer.name.trim().split(/\s+/)[0] ?? ''
  const services = a.appointment_services.map((s) => s.service_name).join(' + ')
  const text = `Oi, ${first}! Aqui é do Studio Réguas. Infelizmente precisamos cancelar seu horário de ${formatLongDate(a.starts_at)} às ${formatTime(a.starts_at)} (${services}). Desculpe o transtorno! Quer remarcar? É só escolher outro horário: ${window.location.origin}/`
  return `https://wa.me/${a.customer.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
}

/** "hoje", "amanhã" ou "sexta-feira, 12 de dezembro" (no fuso da barbearia). */
function dayLabel(startsAt: string, now: Date): string {
  const day = dateInTz(new Date(startsAt), APP_TIMEZONE)
  const today = dateInTz(now, APP_TIMEZONE)
  if (day === today) return 'hoje'
  if (day === addDays(today, 1)) return 'amanhã'
  return formatLongDate(startsAt)
}

/** Link do WhatsApp com o lembrete do horário (dia, hora, serviços e barbeiro). */
export function reminderWhatsappUrl(
  a: {
    starts_at: string
    customer: { name: string; phone: string } | null
    barber?: { display_name: string } | null
    appointment_services: { service_name: string }[]
  },
  now = new Date(),
): string | null {
  if (!a.customer?.phone) return null
  const first = a.customer.name.trim().split(/\s+/)[0] ?? ''
  const services = a.appointment_services.map((s) => s.service_name).join(' + ')
  const day = dayLabel(a.starts_at, now)
  const barber = a.barber ? ` com ${a.barber.display_name}` : ''
  const text = `Oi, ${first}! Aqui é do Studio Réguas. Passando para lembrar do seu horário ${day === 'hoje' || day === 'amanhã' ? day : `de ${day}`} às ${formatTime(a.starts_at)}${services ? ` (${services})` : ''}${barber}. Te esperamos! Se não puder vir, é só avisar por aqui.`
  return `https://wa.me/${a.customer.phone.replace(/\D/g, '')}?text=${encodeURIComponent(text)}`
}
