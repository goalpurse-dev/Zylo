-- Affiliate: promo-only codes + the sign-up bonus capped at 1 credit (owner, 2026-12-19).
--   1. affiliates.promo_only: the code still works for sign-ups (and its bonus), but a referred user's purchase never
--      makes a commission ('promo_only'), so it never counts as an affiliate sale. The owner's own ZYLOAI is the first.
--   2. No sign-up bonus above 1 credit, whatever the caller passes (affiliate_claim, affiliate_resolve_flag): the
--      database enforces it even if an older affiliate-api (30 credits) is still deployed. Credits already given stay.
-- Bodies are the 20261217100000 / 20261217110000 versions with only these changes. Grants are kept by create or replace.
-- Rollback: supabase/rollbacks/20270105100000_affiliate_promo_cap_rollback.sql

alter table public.affiliates add column if not exists promo_only boolean not null default false;

create or replace function public.affiliate_record_payment(p_user_id uuid, p_payment_id text, p_payment_intent text, p_amount_cents integer,
  p_currency text, p_plan text, p_paid_at timestamptz, p_hold_days integer, p_credit_value_cents integer, p_is_test boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r referrals; a affiliates; v_cents int; v_credits int := 0; c commissions;
begin
  if coalesce(p_payment_id, '') = '' then raise exception 'affiliate_record_payment: payment id is required'; end if;
  select * into r from referrals where referred_user_id = p_user_id for update;
  if not found then return jsonb_build_object('result', 'not_referred'); end if;
  select * into c from commissions where payment_id = p_payment_id;
  if found then return jsonb_build_object('result', 'duplicate', 'commission_id', c.id); end if;
  if exists (select 1 from commissions where referred_user_id = p_user_id) then return jsonb_build_object('result', 'not_first'); end if;
  if r.review_status = 'rejected' then return jsonb_build_object('result', 'rejected'); end if;
  if coalesce(p_amount_cents, 0) <= 0 then return jsonb_build_object('result', 'zero_amount'); end if;
  select * into a from affiliates where id = r.affiliate_id;
  if a.status <> 'active' then return jsonb_build_object('result', 'affiliate_disabled'); end if;
  if a.promo_only then return jsonb_build_object('result', 'promo_only'); end if;

  if a.payout_type = 'credits' then
    v_credits := floor(round(p_amount_cents * a.credit_rate) / p_credit_value_cents);
    v_cents := v_credits * p_credit_value_cents;
  else
    v_cents := round(p_amount_cents * a.cash_rate);
  end if;

  begin
    insert into commissions (affiliate_id, referred_user_id, payment_id, payment_intent, plan, amount_paid, currency, commission_amount,
      commission_credits, type, on_hold, available_at, is_test, created_at)
    values (a.id, p_user_id, p_payment_id, nullif(p_payment_intent, ''), p_plan, p_amount_cents, lower(coalesce(p_currency, 'eur')), v_cents,
      v_credits, a.payout_type, r.flagged and r.review_status <> 'approved', coalesce(p_paid_at, now()) + make_interval(days => p_hold_days), coalesce(p_is_test, false),
      coalesce(p_paid_at, now()))
    returning * into c;
  exception when unique_violation then
    return jsonb_build_object('result', 'duplicate');
  end;
  return jsonb_build_object('result', 'created', 'commission_id', c.id, 'type', c.type, 'amount', c.commission_amount, 'credits', c.commission_credits, 'on_hold', c.on_hold);
end $$;

create or replace function public.affiliate_claim(p_user_id uuid, p_code text, p_source text, p_ip_hash text, p_window_days integer,
  p_bonus_credits integer, p_link_bonus boolean, p_flag_same_ip boolean, p_max_per_ip integer, p_platform text, p_ip_bonus_days integer)
returns jsonb language plpgsql security definer set search_path = public as $$
declare a affiliates; r referrals; v_created timestamptz; v_plan text; v_flag text; v_bonus boolean := false; v_n int; v_skip text;
  v_credits int := least(greatest(coalesce(p_bonus_credits, 0), 0), 1);  -- owner 2026-12-19: never more than 1 credit
begin
  if p_source not in ('link', 'code') then raise exception 'affiliate_claim: bad source'; end if;
  select * into r from referrals where referred_user_id = p_user_id;
  if found then
    return jsonb_build_object('result', 'already_attributed', 'same', (select lower(code) = lower(coalesce(p_code, '')) from affiliates where id = r.affiliate_id));
  end if;
  select * into a from affiliates where lower(code) = lower(coalesce(p_code, '')) and status = 'active';
  if not found then return jsonb_build_object('result', 'unknown_code'); end if;
  if a.user_id = p_user_id then return jsonb_build_object('result', 'self'); end if;
  select created_at, lower(coalesce(plan_code, 'free')) into v_created, v_plan from profiles where id = p_user_id;
  if v_created is null then return jsonb_build_object('result', 'no_profile'); end if;
  if v_created < now() - make_interval(days => p_window_days) then return jsonb_build_object('result', 'too_old'); end if;
  if v_plan not in ('free', '') or exists (select 1 from credit_grants where user_id = p_user_id and reason in ('topup', 'plan_renewal', 'plan_upgrade')) then
    return jsonb_build_object('result', 'already_paid');
  end if;

  if p_ip_hash is not null then
    if p_flag_same_ip and p_ip_hash = any(a.ip_hashes) then v_flag := 'same_ip_as_affiliate';
    else
      select count(*) into v_n from referrals where affiliate_id = a.id and ip_hash = p_ip_hash;
      if v_n >= p_max_per_ip then v_flag := 'many_signups_one_ip'; end if;
    end if;
  end if;

  begin
    insert into referrals (referred_user_id, affiliate_id, source, flagged, flag_reason, ip_hash, platform)
    values (p_user_id, a.id, p_source, v_flag is not null, v_flag, p_ip_hash,
            case when p_platform in ('tiktok', 'youtube', 'instagram') then p_platform end)
    returning * into r;
  exception when unique_violation then
    return jsonb_build_object('result', 'already_attributed');
  end;

  if v_flag is null and v_credits > 0 and (p_source = 'code' or p_link_bonus) then
    if p_ip_hash is not null and exists (select 1 from referrals where ip_hash = p_ip_hash and bonus_granted and id <> r.id
                                         and created_at > now() - make_interval(days => p_ip_bonus_days)) then
      v_skip := 'ip_recent';
    else
      v_bonus := grant_credits_once(p_user_id, v_credits, 'creator_code_bonus', 'creator_code_bonus:' || p_user_id::text);
      update referrals set bonus_granted = v_bonus where id = r.id;
    end if;
  end if;
  return jsonb_build_object('result', 'claimed', 'display_name', a.display_name, 'code', a.code, 'bonus', v_bonus,
    'bonus_credits', case when v_bonus then v_credits else 0 end, 'flagged', v_flag is not null, 'bonus_skipped', v_skip);
end $$;

create or replace function public.affiliate_resolve_flag(p_referral_id uuid, p_approve boolean, p_bonus_credits integer, p_link_bonus boolean)
returns jsonb language plpgsql security definer set search_path = public as $$
declare r referrals; v_bonus boolean := false;
  v_credits int := least(greatest(coalesce(p_bonus_credits, 0), 0), 1);  -- owner 2026-12-19: never more than 1 credit
begin
  select * into r from referrals where id = p_referral_id for update;
  if not found then return jsonb_build_object('result', 'not_found'); end if;
  if p_approve then
    update referrals set review_status = 'approved', reviewed_at = now() where id = r.id;
    update commissions set on_hold = false where referred_user_id = r.referred_user_id and status in ('pending', 'available');
    if not r.bonus_granted and v_credits > 0 and (r.source = 'code' or p_link_bonus) then
      v_bonus := grant_credits_once(r.referred_user_id, v_credits, 'creator_code_bonus', 'creator_code_bonus:' || r.referred_user_id::text);
      update referrals set bonus_granted = v_bonus where id = r.id;
    end if;
  else
    update referrals set review_status = 'rejected', reviewed_at = now() where id = r.id;
    update commissions set status = 'reversed', reversed_at = now(), reversed_reason = 'referral rejected'
    where referred_user_id = r.referred_user_id and status in ('pending', 'available');
  end if;
  return jsonb_build_object('result', case when p_approve then 'approved' else 'rejected' end, 'bonus', v_bonus);
end $$;

-- The owner's own code: a promo code, never an affiliate sale.
update public.affiliates set promo_only = true where code = 'ZYLOAI';
