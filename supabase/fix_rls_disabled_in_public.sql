-- ==============================================================================
-- EMERGENCY RLS LOCKDOWN SCRIPT for cvikeikqhxxkwdupglpp.supabase.co
-- Resolves Supabase Security Alert: rls_disabled_in_public
-- Run this in Supabase Dashboard -> SQL Editor -> New Query -> Run
-- ==============================================================================

-- 1. Non-recursive auth helper functions (idempotent)
CREATE OR REPLACE FUNCTION public.auth_school_id()
RETURNS UUID
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT school_id FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.auth_user_role()
RETURNS TEXT
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.auth_is_super_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1 FROM public.profiles
        WHERE id = auth.uid() AND role = 'super_admin'
    );
$$;

GRANT EXECUTE ON FUNCTION public.auth_school_id() TO authenticated;
GRANT EXECUTE ON FUNCTION public.auth_user_role() TO authenticated;
GRANT EXECUTE ON FUNCTION public.auth_is_super_admin() TO authenticated;

-- 2. subscription_plans (Public catalog — read-only for users, writes restricted to super_admin/service_role)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'subscription_plans' AND table_type = 'BASE TABLE'
    ) THEN
        ALTER TABLE public.subscription_plans ENABLE ROW LEVEL SECURITY;

        DROP POLICY IF EXISTS "Anyone can view active subscription plans" ON public.subscription_plans;
        CREATE POLICY "Anyone can view active subscription plans"
        ON public.subscription_plans FOR SELECT
        TO anon, authenticated
        USING (true);

        DROP POLICY IF EXISTS "Only super admin can manage subscription plans" ON public.subscription_plans;
        CREATE POLICY "Only super admin can manage subscription plans"
        ON public.subscription_plans FOR ALL
        TO authenticated
        USING (public.auth_is_super_admin())
        WITH CHECK (public.auth_is_super_admin());
    END IF;
END $$;

-- 3. demo_bookings (Landing page lead form — public INSERT, super_admin-only READ/MANAGE)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'demo_bookings' AND table_type = 'BASE TABLE'
    ) THEN
        ALTER TABLE public.demo_bookings ENABLE ROW LEVEL SECURITY;

        DROP POLICY IF EXISTS "Allow public insert to demo_bookings" ON public.demo_bookings;
        CREATE POLICY "Allow public insert to demo_bookings"
        ON public.demo_bookings FOR INSERT
        TO anon, authenticated
        WITH CHECK (true);

        DROP POLICY IF EXISTS "Allow authenticated read to demo_bookings" ON public.demo_bookings;
        DROP POLICY IF EXISTS "Only super admin can manage demo_bookings" ON public.demo_bookings;
        CREATE POLICY "Only super admin can manage demo_bookings"
        ON public.demo_bookings FOR SELECT
        TO authenticated
        USING (public.auth_is_super_admin());

        DROP POLICY IF EXISTS "Only super admin can update demo_bookings" ON public.demo_bookings;
        CREATE POLICY "Only super admin can update demo_bookings"
        ON public.demo_bookings FOR UPDATE
        TO authenticated
        USING (public.auth_is_super_admin())
        WITH CHECK (public.auth_is_super_admin());
    END IF;
END $$;

-- 4. Ensure RLS is enabled on profiles & schools (policies preserved if already set by enable_multi_tenant_rls.sql)
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.schools ENABLE ROW LEVEL SECURITY;

-- 5. All school-scoped base tables (safe check for BASE TABLE so views are skipped)
DO $$
DECLARE
    tbl TEXT;
    tables_list TEXT[] := ARRAY[
        'students',
        'classes',
        'subjects',
        'subject_assignments',
        'teacher_assignments',
        'teacher_attendance',
        'payroll_records',
        'timetable_entries',
        'guardians',
        'exam_results',
        'exam_submissions',
        'exam_config',
        'exam_report_status',
        'student_report_cards',
        'attendance',
        'feeding_logs',
        'fee_structure',
        'student_invoices',
        'transactions',
        'payment_requests',
        'academic_terms',
        'app_notifications',
        'message_logs',
        'support_tickets'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables_list LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = tbl AND table_type = 'BASE TABLE'
        ) THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', tbl);

            -- Only add fallback school-isolation policy if the table has NO policies yet
            IF NOT EXISTS (
                SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = tbl
            ) THEN
                EXECUTE format(
                    'CREATE POLICY "School isolation policy" ON public.%I FOR ALL TO authenticated ' ||
                    'USING (school_id = public.auth_school_id() OR public.auth_is_super_admin()) ' ||
                    'WITH CHECK (school_id = public.auth_school_id() OR public.auth_is_super_admin());',
                    tbl
                );
            END IF;
        END IF;
    END LOOP;
END $$;

-- 6. student_guardians (scoped via student_id -> students.school_id)
DO $$
BEGIN
    IF EXISTS (
        SELECT 1 FROM information_schema.tables
        WHERE table_schema = 'public' AND table_name = 'student_guardians' AND table_type = 'BASE TABLE'
    ) THEN
        ALTER TABLE public.student_guardians ENABLE ROW LEVEL SECURITY;
        IF NOT EXISTS (
            SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = 'student_guardians'
        ) THEN
            CREATE POLICY "School isolation for student_guardians"
            ON public.student_guardians FOR ALL TO authenticated
            USING (
                EXISTS (
                    SELECT 1 FROM public.students s
                    WHERE s.id = student_id
                      AND (s.school_id = public.auth_school_id() OR public.auth_is_super_admin())
                )
            )
            WITH CHECK (
                EXISTS (
                    SELECT 1 FROM public.students s
                    WHERE s.id = student_id
                      AND (s.school_id = public.auth_school_id() OR public.auth_is_super_admin())
                )
            );
        END IF;
    END IF;
END $$;

-- 7. Billing & wallet tables (read-only for schools; writes only via service_role / SECURITY DEFINER RPCs)
DO $$
DECLARE
    btbl TEXT;
    billing_tables TEXT[] := ARRAY[
        'school_subscriptions',
        'school_billing_invoices',
        'sms_purchases',
        'school_wallet_transactions'
    ];
BEGIN
    FOREACH btbl IN ARRAY billing_tables LOOP
        IF EXISTS (
            SELECT 1 FROM information_schema.tables
            WHERE table_schema = 'public' AND table_name = btbl AND table_type = 'BASE TABLE'
        ) THEN
            EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', btbl);
            IF NOT EXISTS (
                SELECT 1 FROM pg_policies WHERE schemaname = 'public' AND tablename = btbl
            ) THEN
                EXECUTE format(
                    'CREATE POLICY "School read own billing" ON public.%I FOR SELECT TO authenticated ' ||
                    'USING (school_id = public.auth_school_id() OR public.auth_is_super_admin());',
                    btbl
                );
            END IF;
        END IF;
    END LOOP;
END $$;

-- 8. CATCH-ALL SAFETY NET: Lock down ANY other remaining public table with RLS disabled
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT tablename
        FROM pg_tables
        WHERE schemaname = 'public'
          AND rowsecurity = false
    LOOP
        EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY;', r.tablename);
        RAISE NOTICE 'Locked down previously unprotected table: public.%', r.tablename;
    END LOOP;
END $$;

-- 9. VERIFICATION: Every row returned below MUST show rowsecurity = true
SELECT tablename, rowsecurity
FROM pg_tables
WHERE schemaname = 'public'
ORDER BY rowsecurity ASC, tablename ASC;
