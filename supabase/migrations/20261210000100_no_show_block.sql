-- =============================================================================
-- Bloqueio de agendamento online por faltas ("não compareceu").
--
-- O dono define em Configurações quantas faltas bloqueiam o cliente
-- (app_settings.no_show_block_limit; vazio = desligado). Conta o total de
-- faltas desde sempre, ou desde a última vez que o dono liberou o cliente.
-- O dono também bloqueia/libera na mão em Gestão › Clientes.
--
-- Só o agendamento online (create-appointment) é barrado; o dono e os
-- barbeiros continuam podendo marcar o cliente pelo app.
-- =============================================================================

alter table public.app_settings
  add column no_show_block_limit integer
    check (no_show_block_limit is null or no_show_block_limit between 1 and 50);

alter table public.customers
  -- bloqueado na mão pelo dono
  add column blocked boolean not null default false,
  -- faltas até aqui não contam mais (o dono liberou o cliente)
  add column no_shows_cleared_at timestamptz;

-- Cliente pode agendar online? Olha todas as linhas de cliente desse celular
-- (e a da conta logada, se houver). Usada pela Edge Function create-appointment.
create function public.customer_booking_blocked(p_phone text, p_auth_user_id uuid default null)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  with rows as (
    select c.id, c.blocked, c.no_shows_cleared_at
    from public.customers c
    where c.phone = p_phone
       or (p_auth_user_id is not null and c.auth_user_id = p_auth_user_id)
  )
  select
    coalesce((select bool_or(r.blocked) from rows r), false)
    or coalesce((
      select st.no_show_block_limit <= (
        select count(*)
        from public.appointments a
        join rows r on r.id = a.customer_id
        where a.status = 'no_show'
          and a.starts_at > coalesce(r.no_shows_cleared_at, '-infinity'::timestamptz)
      )
      from public.app_settings st
      limit 1
    ), false);
$$;

-- Dono bloqueia ou libera o cliente. Liberar também zera a contagem de faltas
-- (as antigas deixam de contar) em todas as linhas desse celular.
create function public.admin_set_customer_blocked(p_id uuid, p_blocked boolean)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_phone text;
begin
  if not (select private.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;

  select phone into v_phone from public.customers where id = p_id;
  if not found then
    raise exception 'not_found' using errcode = 'P0002';
  end if;

  if p_blocked then
    update public.customers set blocked = true where id = p_id;
  else
    update public.customers
       set blocked = false, no_shows_cleared_at = now()
     where id = p_id or phone = v_phone;
  end if;
end;
$$;

revoke all on function public.customer_booking_blocked(text, uuid) from public, anon, authenticated;
grant execute on function public.customer_booking_blocked(text, uuid) to service_role;

revoke all on function public.admin_set_customer_blocked(uuid, boolean) from public, anon;
grant execute on function public.admin_set_customer_blocked(uuid, boolean) to authenticated, service_role;
