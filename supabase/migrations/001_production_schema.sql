-- ============================================================================
-- SAFAR AI — Production PostgreSQL & Supabase Schema (10M+ User Scale)
-- Includes strict referential integrity, composite indexes, Row-Level Security
-- (RLS), atomic wallet ledger RPCs, and audit logging.
-- ============================================================================

-- Extensions
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ----------------------------------------------------------------------------
-- 1. USER PROFILES
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.profiles (
  id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email TEXT NOT NULL,
  full_name TEXT NOT NULL DEFAULT 'Safar Traveler',
  home_city TEXT NOT NULL DEFAULT 'Mumbai',
  preferred_currency TEXT NOT NULL DEFAULT 'INR' CHECK (char_length(preferred_currency) BETWEEN 3 AND 5),
  dietary_prefs TEXT,
  accessibility_prefs TEXT,
  plan_tier TEXT NOT NULL DEFAULT 'free' CHECK (plan_tier IN ('free', 'pro', 'enterprise')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ----------------------------------------------------------------------------
-- 2. TRIPS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  origin TEXT NOT NULL DEFAULT 'Mumbai',
  destination TEXT NOT NULL,
  country TEXT NOT NULL DEFAULT 'Global',
  start_date DATE NOT NULL,
  end_date DATE NOT NULL,
  travelers INTEGER NOT NULL DEFAULT 2 CHECK (travelers BETWEEN 1 AND 50),
  budget NUMERIC(14, 2) NOT NULL CHECK (budget >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  interests TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  dietary TEXT,
  accessibility TEXT,
  cover_image TEXT,
  status TEXT NOT NULL DEFAULT 'planning' CHECK (status IN ('planning', 'upcoming', 'active', 'completed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CONSTRAINT valid_trip_dates CHECK (end_date >= start_date)
);

CREATE INDEX IF NOT EXISTS idx_trips_user_created ON public.trips(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_trips_status ON public.trips(user_id, status);

-- ----------------------------------------------------------------------------
-- 3. ITINERARY DAYS & STOPS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.itinerary_days (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  day_number INTEGER NOT NULL CHECK (day_number >= 1),
  date DATE NOT NULL,
  title TEXT,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_itinerary_days_trip ON public.itinerary_days(trip_id, day_number ASC);

CREATE TABLE IF NOT EXISTS public.itinerary_stops (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  day_id UUID NOT NULL REFERENCES public.itinerary_days(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  time TEXT NOT NULL,
  title TEXT NOT NULL,
  description TEXT,
  place_id TEXT,
  latitude DOUBLE PRECISION,
  longitude DOUBLE PRECISION,
  duration_minutes INTEGER CHECK (duration_minutes IS NULL OR duration_minutes >= 0),
  estimated_cost NUMERIC(12, 2) DEFAULT 0 CHECK (estimated_cost IS NULL OR estimated_cost >= 0),
  currency TEXT DEFAULT 'INR',
  category TEXT NOT NULL DEFAULT 'activity' CHECK (category IN ('transport', 'accommodation', 'meal', 'activity', 'sightseeing', 'shopping', 'rest', 'other')),
  is_optional BOOLEAN NOT NULL DEFAULT FALSE,
  is_completed BOOLEAN NOT NULL DEFAULT FALSE,
  booking_ref TEXT,
  sort_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_itinerary_stops_day ON public.itinerary_stops(day_id, sort_order ASC);
CREATE INDEX IF NOT EXISTS idx_itinerary_stops_trip ON public.itinerary_stops(trip_id);

-- ----------------------------------------------------------------------------
-- 4. EXPENSES LEDGER (Decimal-Exact FinTech Tracking)
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.expenses (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  category TEXT NOT NULL CHECK (category IN (
    'flights', 'trains', 'buses', 'local_transport', 'accommodation',
    'meals', 'activities', 'visa_documents', 'insurance', 'fees_taxes',
    'shopping', 'emergency', 'other'
  )),
  date DATE NOT NULL DEFAULT CURRENT_DATE,
  paid_by TEXT NOT NULL DEFAULT 'Me',
  notes TEXT,
  receipt_url TEXT,
  is_refunded BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_expenses_trip_date ON public.expenses(trip_id, date DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_expenses_user ON public.expenses(user_id);

-- ----------------------------------------------------------------------------
-- 5. TRIP WALLETS & ATOMIC TRANSACTION LEDGER
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.trip_wallets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID UNIQUE NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  provider TEXT NOT NULL DEFAULT 'SAFAR_VAULT',
  provider_account_id TEXT,
  funded_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (funded_amount >= 0),
  spent_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (spent_amount >= 0),
  pending_amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (pending_amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  daily_limit NUMERIC(14, 2) CHECK (daily_limit IS NULL OR daily_limit >= 0),
  trip_limit NUMERIC(14, 2) CHECK (trip_limit IS NULL OR trip_limit >= 0),
  low_balance_threshold NUMERIC(14, 2) DEFAULT 3000,
  is_demo BOOLEAN NOT NULL DEFAULT TRUE,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'frozen', 'closed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wallet_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wallet_id UUID NOT NULL REFERENCES public.trip_wallets(id) ON DELETE CASCADE,
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('funding', 'spend', 'hold', 'release', 'refund', 'fee')),
  status TEXT NOT NULL DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed', 'reversed')),
  amount NUMERIC(14, 2) NOT NULL CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  description TEXT NOT NULL,
  provider_ref TEXT,
  idempotency_key TEXT UNIQUE NOT NULL,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_txns_wallet ON public.wallet_transactions(wallet_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 6. SAVED BOOKING PASSES & VOUCHERS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.saved_passes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES public.trips(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  type TEXT NOT NULL CHECK (type IN ('flight', 'hotel', 'train', 'bus', 'car_rental', 'activity', 'restaurant', 'other')),
  title TEXT NOT NULL,
  provider TEXT NOT NULL,
  confirmation_code TEXT,
  amount NUMERIC(14, 2) NOT NULL DEFAULT 0 CHECK (amount >= 0),
  currency TEXT NOT NULL DEFAULT 'INR',
  booking_date DATE NOT NULL DEFAULT CURRENT_DATE,
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'confirmed', 'cancelled')),
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_saved_passes_user_trip ON public.saved_passes(user_id, trip_id, created_at DESC);

-- ----------------------------------------------------------------------------
-- 7. SECURITY & COMPLIANCE AUDIT LOGS
-- ----------------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  user_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id TEXT,
  metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_audit_logs_user ON public.audit_logs(user_id, created_at DESC);

-- ============================================================================
-- ROW-LEVEL SECURITY (RLS) POLICIES
-- ============================================================================
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trips ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_days ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.itinerary_stops ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.expenses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.trip_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wallet_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.saved_passes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;

-- Profiles
CREATE POLICY "profiles_self_select" ON public.profiles FOR SELECT USING (auth.uid() = id);
CREATE POLICY "profiles_self_insert" ON public.profiles FOR INSERT WITH CHECK (auth.uid() = id);
CREATE POLICY "profiles_self_update" ON public.profiles FOR UPDATE USING (auth.uid() = id) WITH CHECK (auth.uid() = id);

-- Trips
CREATE POLICY "trips_owner_all" ON public.trips FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Itinerary Days & Stops
CREATE POLICY "days_owner_all" ON public.itinerary_days FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "stops_owner_all" ON public.itinerary_stops FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Expenses
CREATE POLICY "expenses_owner_all" ON public.expenses FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Wallets & Transactions
CREATE POLICY "wallets_owner_all" ON public.trip_wallets FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "wallet_txns_owner_select" ON public.wallet_transactions FOR SELECT USING (auth.uid() = user_id);
CREATE POLICY "wallet_txns_owner_insert" ON public.wallet_transactions FOR INSERT WITH CHECK (auth.uid() = user_id);

-- Saved Passes
CREATE POLICY "passes_owner_all" ON public.saved_passes FOR ALL USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

-- Audit Logs (read-only for owner; writes happen via security definer triggers/functions)
CREATE POLICY "audit_owner_select" ON public.audit_logs FOR SELECT USING (auth.uid() = user_id);

-- ============================================================================
-- ATOMIC WALLET FUNDING RPC (Idempotent + Row-Locked against Race Conditions)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.fund_trip_wallet(
  p_trip_id UUID,
  p_amount NUMERIC,
  p_idempotency_key TEXT,
  p_description TEXT DEFAULT 'Trip Wallet Deposit'
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_wallet public.trip_wallets%ROWTYPE;
  v_existing public.wallet_transactions%ROWTYPE;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;
  IF p_amount IS NULL OR p_amount <= 0 OR p_amount > 10000000 THEN
    RAISE EXCEPTION 'Invalid deposit amount';
  END IF;

  -- Idempotency check
  SELECT * INTO v_existing FROM public.wallet_transactions WHERE idempotency_key = p_idempotency_key;
  IF FOUND THEN
    SELECT * INTO v_wallet FROM public.trip_wallets WHERE id = v_existing.wallet_id;
    RETURN jsonb_build_object('wallet', to_jsonb(v_wallet), 'transaction', to_jsonb(v_existing), 'deduplicated', true);
  END IF;

  -- Verify ownership and lock wallet row
  SELECT * INTO v_wallet FROM public.trip_wallets WHERE trip_id = p_trip_id AND user_id = v_uid FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.trip_wallets (trip_id, user_id, funded_amount)
    VALUES (p_trip_id, v_uid, 0)
    RETURNING * INTO v_wallet;
  END IF;

  UPDATE public.trip_wallets
  SET funded_amount = funded_amount + p_amount, updated_at = NOW()
  WHERE id = v_wallet.id
  RETURNING * INTO v_wallet;

  INSERT INTO public.wallet_transactions (
    wallet_id, trip_id, user_id, type, status, amount, currency, description, idempotency_key, provider_ref
  )
  VALUES (
    v_wallet.id, p_trip_id, v_uid, 'funding', 'completed', p_amount, v_wallet.currency,
    p_description, p_idempotency_key, 'SAFAR-' || UPPER(SUBSTRING(REPLACE(gen_random_uuid()::TEXT, '-', ''), 1, 10))
  )
  RETURNING * INTO v_existing;

  INSERT INTO public.audit_logs (user_id, action, resource_type, resource_id, metadata)
  VALUES (v_uid, 'wallet.funded', 'trip_wallet', v_wallet.id::TEXT, jsonb_build_object('amount', p_amount, 'trip_id', p_trip_id));

  RETURN jsonb_build_object('wallet', to_jsonb(v_wallet), 'transaction', to_jsonb(v_existing), 'deduplicated', false);
END;
$$;
