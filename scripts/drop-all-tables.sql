-- Drop all tables in the public schema
DO $$ 
DECLARE
    table_record RECORD;
BEGIN
    FOR table_record IN 
        SELECT tablename 
        FROM pg_tables 
        WHERE schemaname = 'public'
    LOOP
        EXECUTE 'DROP TABLE IF EXISTS public.' || quote_ident(table_record.tablename) || ' CASCADE';
    END LOOP;
END $$;

-- Drop all custom types (ENUMs)
DO $$ 
DECLARE
    type_record RECORD;
BEGIN
    FOR type_record IN 
        SELECT typname 
        FROM pg_type t
        JOIN pg_namespace n ON t.typnamespace = n.oid
        WHERE n.nspname = 'public' 
        AND t.typtype = 'e'
    LOOP
        EXECUTE 'DROP TYPE IF EXISTS public.' || quote_ident(type_record.typname) || ' CASCADE';
    END LOOP;
END $$;
