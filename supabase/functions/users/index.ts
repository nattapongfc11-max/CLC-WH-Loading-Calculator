// Supabase Edge Function: users  ("Create ID" on the admin Users page).  Deploy with verify_jwt = false; the handler authenticates the caller itself with auth.getUser()
// and only lets an admin through.  SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided automatically by Supabase – no secret has to be created.
// Optional secret: ALLOWED_ORIGINS="https://site1,https://site2"
import { createClient } from 'npm:@supabase/supabase-js@2';
import { createHandler } from './handler.mjs';

const env = Deno.env.toObject();

Deno.serve(createHandler(async (req: Request) => {
  const deps: any = { env, auth: null };
  const authz = req.headers.get('authorization') || '';
  if (!/^Bearer\s+\S+/i.test(authz) || !env.SUPABASE_URL || !env.SUPABASE_ANON_KEY) return deps;
  // Everything about the caller (who they are, their role, the user_roles write) runs AS THE CALLER, so the database guards (admin only, last admin) stay in force.
  const sb = createClient(env.SUPABASE_URL, env.SUPABASE_ANON_KEY, { global: { headers: { Authorization: authz } }, auth: { persistSession: false } });
  const { data: u, error: ue } = await sb.auth.getUser();
  if (ue || !u?.user) return deps;
  const { data: role } = await sb.rpc('clc_role');
  // The service-role key is used for ONE thing: creating / undoing the auth user.
  const svc = env.SUPABASE_SERVICE_ROLE_KEY ? createClient(env.SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false, autoRefreshToken: false } }) : null;
  deps.auth = {
    role: role || null,
    userId: u.user.id,
    admin: svc ? {
      createUser: async ({ email, password }: { email: string; password: string }) => {
        const { data, error } = await svc.auth.admin.createUser({ email, password, email_confirm: true });
        if (error || !data?.user) {
          const code = String((error as any)?.code || ''), msg = String(error?.message || '');
          if (code === 'email_exists' || code === 'user_already_exists' || /already (been )?registered|already exists/i.test(msg)) return { error: 'exists' };
          if (code === 'weak_password' || /password/i.test(msg)) return { error: 'weak_password' };
          if (code === 'email_address_invalid' || /invalid.*email/i.test(msg)) return { error: 'invalid_email' };
          return { error: 'other' };
        }
        return { id: data.user.id };
      },
      deleteUser: async (id: string) => { await svc.auth.admin.deleteUser(id); }
    } : null,
    db: {
      setRole: async (row: { user_id: string; email: string; role: string; perms: string[] }) => {
        const rec: any = { user_id: row.user_id, email: row.email, role: row.role };
        if (row.perms && row.perms.length) rec.perms = row.perms;   // otherwise the guard trigger fills the role template
        const { error } = await sb.from('user_roles').upsert(rec, { onConflict: 'user_id' });
        return error ? { error: error.message } : { ok: true };
      }
    }
  };
  return deps;
}));
