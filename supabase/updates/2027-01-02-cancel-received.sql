-- A received remittance can be cancelled, by someone who neither sent nor received it.
-- Replaces the function of remittances.sql; its trigger stays in place. No existing row is changed.

create or replace function public.guard_remittance() returns trigger
language plpgsql set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    raise exception 'REMITTANCE_IS_IMMUTABLE';
  end if;
  if tg_op = 'INSERT' then
    if new.status <> 'SENT' then raise exception 'INVALID_TRANSITION'; end if;
    return new;
  end if;
  if (old.status, new.status) not in (('SENT', 'RECEIVED'), ('SENT', 'CANCELLED'), ('RECEIVED', 'CANCELLED')) then
    raise exception 'INVALID_TRANSITION';
  end if;
  if (new.id, new.driver_id, new.driver_name, new.supervisor_id, new.supervisor_name, new.business_date,
      new.declared_amount, new.handover_photo, new.signature, new.content_hash, new.signed_at)
     is distinct from
     (old.id, old.driver_id, old.driver_name, old.supervisor_id, old.supervisor_name, old.business_date,
      old.declared_amount, old.handover_photo, old.signature, old.content_hash, old.signed_at)
  then
    raise exception 'REMITTANCE_IS_IMMUTABLE';
  end if;
  if old.status = 'RECEIVED' then
    -- What the treasurer counted stays readable after the cancellation.
    if (new.treasurer_id, new.treasurer_name, new.received_amount, new.receipt_photo, new.comment, new.received_at)
       is distinct from
       (old.treasurer_id, old.treasurer_name, old.received_amount, old.receipt_photo, old.comment, old.received_at)
    then
      raise exception 'REMITTANCE_IS_IMMUTABLE';
    end if;
    if new.cancelled_by in (old.supervisor_id, old.treasurer_id) then
      raise exception 'HANDLER_CANNOT_CANCEL';
    end if;
  end if;
  return new;
end $$;
