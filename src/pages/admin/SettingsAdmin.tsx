import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { ErrorState, Spinner } from '@/components/states'
import { Button, Card, Input, Notice, SectionTitle } from '@/components/ui'
import { errorMessage } from '@/lib/api'
import { supabase } from '@/lib/supabase'
import { ReturnReminderSettings } from './ReturnReminderSettings'

const int = (min: number, max: number) =>
  z.coerce.number<string | number>().int('Número inteiro.').min(min, `Mínimo ${min}.`).max(max, `Máximo ${max}.`)

const schema = z.object({
  min_booking_notice_min: int(0, 10_080),
  max_booking_days: int(1, 365),
  cancel_min_notice_hours: int(0, 168),
  slot_step_min: int(5, 120),
})
type Values = z.input<typeof schema>
type Parsed = z.output<typeof schema>

export function SettingsAdmin() {
  const qc = useQueryClient()
  const settings = useQuery({
    queryKey: ['admin', 'settings'],
    queryFn: async () => {
      const { data, error } = await supabase.from('app_settings').select('*').single()
      if (error) throw error
      return data
    },
  })
  const form = useForm<Values, unknown, Parsed>({ resolver: zodResolver(schema) })
  const { reset } = form
  useEffect(() => {
    if (settings.data) reset(settings.data)
  }, [settings.data, reset])

  const save = useMutation({
    mutationFn: async (v: Parsed) => {
      const { error } = await supabase.from('app_settings').update(v).eq('id', true)
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] })
      void qc.invalidateQueries({ queryKey: ['catalog'] })
    },
  })

  if (settings.isPending) return <Spinner />
  if (settings.isError) return <ErrorState message={errorMessage(settings.error)} />

  const e = form.formState.errors
  return (
    <div className="space-y-8">
      <section>
        <SectionTitle>Regras da agenda</SectionTitle>
        <Card>
          <form noValidate onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-3">
            <Input
              label="Antecedência mínima para agendar (minutos)"
              type="number"
              hint="Ex.: 60 = só aceita horários a partir de 1h no futuro."
              error={e.min_booking_notice_min?.message}
              {...form.register('min_booking_notice_min')}
            />
            <Input
              label="Agenda aberta até (dias à frente)"
              type="number"
              error={e.max_booking_days?.message}
              {...form.register('max_booking_days')}
            />
            <Input
              label="Cliente pode cancelar até (horas antes)"
              type="number"
              error={e.cancel_min_notice_hours?.message}
              {...form.register('cancel_min_notice_hours')}
            />
            <Input
              label="Intervalo entre horários (minutos)"
              type="number"
              hint="Grade de horários oferecidos: 15 = 9:00, 9:15, 9:30…"
              error={e.slot_step_min?.message}
              {...form.register('slot_step_min')}
            />
            <p className="text-xs text-muted">Fuso horário: {settings.data.timezone}</p>
            {save.isError ? <Notice tone="error">{errorMessage(save.error)}</Notice> : null}
            {save.isSuccess ? <Notice tone="success">Configurações salvas.</Notice> : null}
            <Button type="submit" loading={save.isPending}>
              Salvar
            </Button>
          </form>
        </Card>
      </section>
      <NoShowSettings key={settings.data.no_show_block_limit ?? 'off'} current={settings.data.no_show_block_limit} />
      <ReturnReminderSettings />
    </div>
  )
}

/** Bloqueio de agendamento online depois de X faltas. */
function NoShowSettings({ current }: { current: number | null }) {
  const qc = useQueryClient()
  const [value, setValue] = useState(current === null ? '' : String(current))
  const n = value.trim() === '' ? null : Number(value)
  const invalid = n !== null && (!Number.isInteger(n) || n < 1 || n > 50)

  const save = useMutation({
    mutationFn: async () => {
      const { error } = await supabase.from('app_settings').update({ no_show_block_limit: n }).eq('id', true)
      if (error) throw error
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['admin'] })
      void qc.invalidateQueries({ queryKey: ['catalog'] })
    },
  })

  return (
    <section>
      <SectionTitle>Faltas</SectionTitle>
      <Card>
        <form
          noValidate
          className="space-y-3"
          onSubmit={(e) => {
            e.preventDefault()
            if (!invalid) save.mutate()
          }}
        >
          <Input
            label="Bloquear agendamento online depois de quantas faltas"
            type="number"
            inputMode="numeric"
            min={1}
            max={50}
            placeholder="Desligado"
            hint="Faltas = atendimentos marcados como “Não compareceu”. Deixe vazio para não bloquear ninguém."
            error={invalid ? 'Use um número de 1 a 50, ou deixe vazio.' : undefined}
            value={value}
            onChange={(e) => {
              setValue(e.target.value)
              save.reset()
            }}
          />
          <p className="text-xs text-muted">
            O cliente bloqueado não consegue marcar pelo site; você e os barbeiros ainda podem marcar para ele pelo app.
            Para liberar, abra o cliente em Gestão › Clientes.
          </p>
          {save.isError ? <Notice tone="error">{errorMessage(save.error)}</Notice> : null}
          {save.isSuccess ? <Notice tone="success">Salvo.</Notice> : null}
          <Button type="submit" variant="secondary" disabled={invalid} loading={save.isPending}>
            Salvar
          </Button>
        </form>
      </Card>
    </section>
  )
}
