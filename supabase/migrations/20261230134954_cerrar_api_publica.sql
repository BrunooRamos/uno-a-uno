-- La app no usa la API pública de Supabase. Además de RLS sin políticas, se le quitan los permisos.
do $$
declare rol text;
begin
  foreach rol in array array['anon', 'authenticated'] loop
    if exists (select from pg_roles where rolname = rol) then
      execute format('revoke all on public.personas, public.reuniones from %I', rol);
    end if;
  end loop;
end $$;
