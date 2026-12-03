// "Create ID" for the admin Users page (Supabase Edge Function "users").
// An admin types e-mail + a temporary password + role; the account is created already confirmed (no confirmation e-mail) and gets its role / permissions
// in user_roles, so the person can sign in straight away. Creating an auth user needs the service-role key, which only lives inside the function:
// the browser never sees it, and every request is checked against the CALLER's own session first (role must be admin).
// Pure logic – all I/O comes in through `getDeps`, so it is unit-tested in Node (tests/createuser.test.js). Passwords are never logged or echoed back.
export const ROLES = ['admin', 'logistics', 'warehouse', 'viewer'];
export const ALL_PERMS = ['plans.view', 'plans.view_own', 'plans.edit', 'plans.create', 'plans.slide', 'plans.delete', 'plans.delete_own', 'parts.view', 'parts.edit', 'parts.delete', 'masters.view', 'masters.edit', 'masters.delete', 'photos.view', 'photos.edit'];
export const MIN_PASSWORD = 8, MAX_PASSWORD = 72;   // 72 = bcrypt limit used by Supabase Auth
// v3.29: the site is moving to the GitHub Organization ptm-warehouse; both addresses are allowed during and after the move
const DEFAULT_ORIGINS = ['https://nattapongfc11-max.github.io', 'https://ptm-warehouse.github.io', 'http://localhost:8000', 'http://localhost:8080', 'http://127.0.0.1:8000'];

export const cleanEmail = v => String(v == null ? '' : v).trim().toLowerCase();
export const validEmail = e => e.length <= 254 && /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/.test(e);
// Returns '' when the password is acceptable, otherwise a short Thai message (the browser shows it as is).
export function passwordProblem(p) {
  if (typeof p !== 'string' || !p) return 'ระบุรหัสผ่านชั่วคราว';
  if (p.length < MIN_PASSWORD) return 'รหัสผ่านต้องยาวอย่างน้อย ' + MIN_PASSWORD + ' ตัวอักษร';
  if (p.length > MAX_PASSWORD) return 'รหัสผ่านยาวเกิน ' + MAX_PASSWORD + ' ตัวอักษร';
  if (/\s/.test(p)) return 'รหัสผ่านต้องไม่มีช่องว่าง';
  if (!/[A-Za-z]/.test(p) || !/\d/.test(p)) return 'รหัสผ่านต้องมีทั้งตัวอักษรและตัวเลข';
  return '';
}

function cors(req, env) {
  const origins = (env.ALLOWED_ORIGINS ? String(env.ALLOWED_ORIGINS).split(',').map(s => s.trim()).filter(Boolean) : DEFAULT_ORIGINS);
  const o = req.headers.get('origin') || '';
  return {
    'Access-Control-Allow-Origin': origins.includes(o) ? o : origins[0],
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Vary': 'Origin'
  };
}

// deps.auth = { role, userId, admin: { createUser({email,password}) -> {id}|{error}, deleteUser(id) }|null, db: { setRole({user_id,email,role,perms}) -> {ok}|{error} } }
export function createHandler(getDeps) {
  return async function handler(req) {
    const deps = await getDeps(req);
    const H = { ...cors(req, deps.env || {}), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' };
    const send = (status, body) => new Response(JSON.stringify(body), { status, headers: H });
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: H });
    if (req.method !== 'POST') return send(405, { error: 'method_not_allowed' });

    let body;
    try { body = await req.json(); } catch { return send(400, { error: 'bad_json' }); }
    const action = body && body.action;

    if (!deps.auth) return send(401, { error: 'unauthorized', message: 'Please sign in again' });
    const { role, admin, db } = deps.auth;
    if (role !== 'admin') return send(403, { error: 'forbidden', message: 'เฉพาะ admin เท่านั้นที่สร้าง ID ได้' });

    if (action === 'status') return send(200, { ok: true, configured: !!admin, roles: ROLES, minPassword: MIN_PASSWORD });
    if (action !== 'create') return send(400, { error: 'bad_request', message: 'unknown action' });
    if (!admin) return send(503, { error: 'not_configured', message: 'ฟังก์ชันสร้าง ID ยังไม่พร้อม (ไม่มี service-role key ในฟังก์ชัน) — ดู README หัวข้อ Admin สร้าง ID' });

    const bad = m => send(400, { error: 'bad_request', message: m });
    const email = cleanEmail(body.email), newRole = String(body.role == null ? '' : body.role);
    if (!validEmail(email)) return bad('อีเมลไม่ถูกต้อง');
    const pw = passwordProblem(body.password);
    if (pw) return bad(pw);
    if (!ROLES.includes(newRole)) return bad('role ไม่ถูกต้อง (ต้องเป็น admin / logistics / warehouse / viewer)');
    let perms = [];   // empty = the database guard fills the role's default permissions (clc_role_perms)
    if (body.perms !== undefined && body.perms !== null) {
      if (!Array.isArray(body.perms) || body.perms.some(p => !ALL_PERMS.includes(p))) return bad('perms ไม่ถูกต้อง');
      perms = [...new Set(body.perms)];
    }
    if (newRole === 'admin') perms = ALL_PERMS.slice();

    let created;
    try { created = await admin.createUser({ email, password: body.password }); } catch { return send(502, { error: 'auth_failed', message: 'สร้างบัญชีไม่สำเร็จ (ติดต่อ Supabase Auth ไม่ได้)' }); }
    if (!created || created.error) {
      const c = created && created.error;
      if (c === 'exists') return send(409, { error: 'exists', message: 'อีเมลนี้มีบัญชีอยู่แล้ว — ให้ผู้ใช้ Login ด้วยรหัสผ่านเดิม แล้วกำหนดสิทธิ์ในตารางผู้ใช้' });
      if (c === 'weak_password') return bad('Supabase ไม่รับรหัสผ่านนี้ (ง่ายเกินไป / อยู่ในรายการรั่วไหล) — ลองรหัสผ่านอื่น');
      if (c === 'invalid_email') return bad('อีเมลไม่ถูกต้อง');
      return send(502, { error: 'auth_failed', message: 'สร้างบัญชีไม่สำเร็จ' });
    }

    let saved;
    try { saved = await db.setRole({ user_id: created.id, email, role: newRole, perms }); } catch { saved = { error: 'db' }; }
    if (!saved || saved.error) {
      // Never leave an account without a role behind: undo the creation (best effort) so the admin can simply try again.
      let undone = true; try { await admin.deleteUser(created.id); } catch { undone = false; }
      return send(500, { error: 'role_not_saved', message: 'สร้างบัญชีแล้วแต่บันทึก role ไม่สำเร็จ' + (undone ? ' — ยกเลิกบัญชีให้แล้ว ลองใหม่อีกครั้ง' : ' — บัญชีค้างอยู่ในรายการ "รออนุมัติ" ให้อนุมัติด้วยตนเอง') });
    }
    return send(200, { ok: true, user_id: created.id, email, role: newRole });
  };
}
