// API do Pemba Bazaar — Cloudflare Worker + base de dados D1.
// Autenticação própria: palavras-passe com PBKDF2-SHA256 e sessões assinadas (HMAC). Sem pagamentos.

const enc = new TextEncoder();
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = m => new HttpError(400, m);

// ---------- Utilitários ----------
const clean = (s, max = 500) => String(s ?? '')
  .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '')
  .replace(/<\s*\/?\s*(script|iframe|object|embed|style|link|meta)[^>]*>/gi, '')
  .trim().slice(0, max);
const isEmail = e => e.length <= 120 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const isPhone = p => { const d = String(p).replace(/\D/g, ''); return d.length >= 7 && d.length <= 15 && /^[+\d][\d\s\-()]*$/.test(String(p).trim()); };
const rid = () => crypto.randomUUID().replace(/-/g, '').slice(0, 16);
const now = () => Date.now();

const toB64 = bytes => { let s = ''; for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)); return btoa(s); };
const fromB64 = str => Uint8Array.from(atob(str), c => c.charCodeAt(0));
const b64u = bytes => toB64(bytes).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = s => fromB64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
const hex = bytes => [...bytes].map(b => b.toString(16).padStart(2, '0')).join('');
const sha256hex = async s => hex(new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s))));
const timingEq = (a, b) => { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; };

async function hashPw(pw, saltB64) {
  const key = await crypto.subtle.importKey('raw', enc.encode(pw), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: unb64u(saltB64), iterations: 100000 }, key, 256);
  return b64u(new Uint8Array(bits));
}
const newSalt = () => b64u(crypto.getRandomValues(new Uint8Array(16)));

function secret(env) {
  if (!env.JWT_SECRET || String(env.JWT_SECRET).length < 16) throw new HttpError(500, 'Servidor mal configurado: defina o segredo JWT_SECRET (mínimo 16 caracteres).');
  return String(env.JWT_SECRET);
}
async function hmac(key, data) {
  const k = await crypto.subtle.importKey('raw', enc.encode(key), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64u(new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(data))));
}
async function signToken(env, uid) {
  const body = b64u(enc.encode(JSON.stringify({ u: uid, e: now() + 30 * 864e5 })));
  return body + '.' + await hmac(secret(env), body);
}
async function readToken(env, tok) {
  const [body, sig] = String(tok).split('.');
  if (!body || !sig) return null;
  if (!timingEq(sig, await hmac(secret(env), body))) return null;
  try { const p = JSON.parse(new TextDecoder().decode(unb64u(body))); return p.e > now() ? p.u : null; } catch { return null; }
}

// ---------- Limite de pedidos ----------
async function rateGet(env, key) {
  const r = await env.DB.prepare('SELECT count, reset_at FROM rate WHERE key = ?').bind(key).first();
  return r && r.reset_at > now() ? r.count : 0;
}
async function rateAdd(env, key, windowSec) {
  const t = now(), until = t + windowSec * 1000;
  await env.DB.prepare('INSERT INTO rate (key, count, reset_at) VALUES (?, 1, ?) ON CONFLICT(key) DO UPDATE SET count = CASE WHEN reset_at < ? THEN 1 ELSE count + 1 END, reset_at = CASE WHEN reset_at < ? THEN ? ELSE reset_at END')
    .bind(key, until, t, t, until).run();
  if (Math.random() < 0.02) {
    await env.DB.prepare('DELETE FROM rate WHERE reset_at < ?').bind(t).run();
    await env.DB.prepare('DELETE FROM reset_tokens WHERE expires_at < ?').bind(t).run();
  }
}
async function rateLimit(env, key, max, windowSec, msg) {
  if (await rateGet(env, key) >= max) throw new HttpError(429, msg || 'Demasiados pedidos. Tente novamente mais tarde.');
  await rateAdd(env, key, windowSec);
}

// ---------- Utilizadores ----------
const adminEmails = env => String(env.ADMIN_EMAILS || '').split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
const userOut = (env, r) => ({
  uid: r.id, name: r.name, email: r.email, phone: r.phone, role: r.role, location: r.location,
  photoURL: r.photo_url || '', blocked: !!r.blocked, createdAt: r.created_at, isAdmin: adminEmails(env).includes(r.email)
});

async function authUser(env, req) {
  const h = req.headers.get('authorization') || '';
  const tok = h.startsWith('Bearer ') ? h.slice(7) : '';
  if (!tok) throw new HttpError(401, 'Inicie sessão para continuar.');
  const uid = await readToken(env, tok);
  if (!uid) throw new HttpError(401, 'Sessão expirada. Inicie sessão novamente.');
  const r = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(uid).first();
  if (!r) throw new HttpError(401, 'Sessão inválida. Inicie sessão novamente.');
  if (r.blocked) throw new HttpError(403, 'Esta conta foi bloqueada por violar as regras da plataforma.');
  return userOut(env, r);
}
const needAdmin = me => { if (!me.isAdmin) throw new HttpError(403, 'Sem permissão.'); };

const ROLES = ['comprador', 'vendedor', 'ambos'];
function checkPassword(pw) {
  if (typeof pw !== 'string' || pw.length < 8 || pw.length > 100 || !/[A-Za-z]/.test(pw) || !/\d/.test(pw)) throw bad('A palavra-passe deve ter pelo menos 8 caracteres, com letras e números.');
}

// ---------- Produtos ----------
const PSEL = 'SELECT p.*, u.name AS sname, u.photo_url AS sphoto, u.blocked AS sblocked FROM products p JOIN users u ON u.id = p.seller_id';
const productOut = r => ({
  id: r.id, sellerId: r.seller_id, sellerName: r.sname, sellerPhoto: r.sphoto || '', title: r.title, description: r.description,
  category: r.category, price: r.price, condition: r.cond, location: r.location, contact: r.contact,
  images: JSON.parse(r.images || '[]'), views: r.views, featured: !!r.featured, createdAt: r.created_at
});
function validProduct(body, me, origin) {
  const title = clean(body.title, 80), description = clean(body.description, 2000), category = clean(body.category, 40);
  const location = clean(body.location, 80), contact = clean(body.contact, 20), price = Math.round(Number(body.price));
  if (title.length < 3) throw bad('O nome deve ter pelo menos 3 caracteres.');
  if (description.length < 10) throw bad('A descrição deve ter pelo menos 10 caracteres.');
  if (!category) throw bad('Escolha uma categoria.');
  if (!Number.isFinite(price) || price < 1 || price >= 1e12) throw bad('Indique um preço válido em Kz.');
  if (body.condition !== 'novo' && body.condition !== 'usado') throw bad('Indique se o produto é novo ou usado.');
  if (location.length < 2) throw bad('Indique a localização.');
  if (!isPhone(contact)) throw bad('Indique um contacto telefónico válido.');
  const imgs = body.images;
  const prefix = `${origin}/api/img/p/${me.uid}/`;
  if (!Array.isArray(imgs) || imgs.length < 1 || imgs.length > 6 || !imgs.every(u => typeof u === 'string' && u.length < 300 && u.startsWith(prefix))) throw bad('Adicione de 1 a 6 fotografias válidas.');
  return { title, description, category, price, cond: body.condition, location, contact, images: JSON.stringify(imgs) };
}
const imageKeyOf = url => { const m = /\/api\/img\/([^?]+)/.exec(url); return m ? decodeURIComponent(m[1]) : null; };

// ---------- Conversas ----------
const CSEL = `SELECT c.*, b.name AS bname, b.photo_url AS bphoto, s.name AS sname, s.photo_url AS sphoto
  FROM chats c JOIN users b ON b.id = c.buyer_id JOIN users s ON s.id = c.seller_id`;
const chatOut = r => ({
  id: r.id, participants: [r.buyer_id, r.seller_id], buyerId: r.buyer_id, sellerId: r.seller_id, productId: r.product_id,
  productTitle: r.product_title, productImage: r.product_image, productPrice: r.product_price,
  buyerName: r.bname, buyerPhoto: r.bphoto || '', sellerName: r.sname, sellerPhoto: r.sphoto || '',
  lastMessage: r.last_message, lastAt: r.last_at, lastSenderId: r.last_sender_id,
  unread: { [r.buyer_id]: r.unread_buyer, [r.seller_id]: r.unread_seller }
});
async function getChatFor(env, id, me) {
  const r = await env.DB.prepare(CSEL + ' WHERE c.id = ?').bind(id).first();
  if (!r || (r.buyer_id !== me.uid && r.seller_id !== me.uid)) throw new HttpError(403, 'Sem permissão para esta conversa.');
  return r;
}

// ---------- E-mail (opcional, via Resend) ----------
async function sendMail(env, to, subject, html) {
  if (!env.RESEND_API_KEY) throw new HttpError(501, 'A recuperação por e-mail ainda não está ativada neste servidor. Peça um link ao administrador.');
  const r = await fetch('https://api.resend.com/emails', {
    method: 'POST', headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.MAIL_FROM || 'Pemba Bazaar <onboarding@resend.dev>', to: [to], subject, html })
  });
  if (!r.ok) throw new HttpError(502, 'Não foi possível enviar o e-mail agora. Tente mais tarde.');
}
async function makeResetLink(env, uid) {
  const raw = hex(crypto.getRandomValues(new Uint8Array(24)));
  await env.DB.prepare('INSERT INTO reset_tokens (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256hex(raw), uid, now() + 3600e3).run();
  const site = String(env.SITE_URL || '').replace(/\/+$/, '');
  return `${site}/login.html?reset=${raw}`;
}

// ---------- Rotas ----------
const routes = [];
const route = (method, path, fn) => routes.push([method, new RegExp('^' + path.replace(/:\w+/g, '([^/]+)') + '$'), fn]);
const J = async req => {
  const len = Number(req.headers.get('content-length') || 0);
  if (len > 120000) throw new HttpError(413, 'Pedido demasiado grande.');
  try { const t = await req.text(); if (t.length > 120000) throw 0; return t ? JSON.parse(t) : {}; } catch { throw bad('Pedido inválido.'); }
};

route('GET', '/api/health', async () => ({ ok: true }));

route('POST', '/api/register', async (c) => {
  const b = await J(c.req);
  const name = clean(b.name, 60), email = String(b.email || '').trim().toLowerCase(), phone = clean(b.phone, 20), location = clean(b.location, 80);
  if (name.length < 2) throw bad('Indique o seu nome (mín. 2 letras).');
  if (!isEmail(email)) throw bad('Introduza um e-mail válido.');
  if (!isPhone(phone)) throw bad('Introduza um telefone válido.');
  if (location.length < 2) throw bad('Indique a sua localização.');
  if (!ROLES.includes(b.role)) throw bad('Tipo de conta inválido.');
  checkPassword(b.password);
  await rateLimit(c.env, 'reg:' + c.ip, 30, 3600, 'Demasiados registos a partir desta ligação. Tente mais tarde.');
  if (await c.env.DB.prepare('SELECT 1 AS x FROM users WHERE email = ?').bind(email).first()) throw bad('Este e-mail já está registado.');
  const id = 'u' + rid(), salt = newSalt(), t = now();
  await c.env.DB.prepare('INSERT INTO users (id, name, email, pw_hash, pw_salt, phone, role, location, photo_url, blocked, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?)')
    .bind(id, name, email, await hashPw(b.password, salt), salt, phone, b.role, location, '', t).run();
  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  return { token: await signToken(c.env, id), user: userOut(c.env, row) };
});

route('POST', '/api/login', async (c) => {
  const b = await J(c.req);
  const email = String(b.email || '').trim().toLowerCase(), key = 'login:' + email;
  if (await rateGet(c.env, key) >= 5) throw new HttpError(429, 'Demasiadas tentativas falhadas. Aguarde 15 minutos e tente de novo.');
  const r = email ? await c.env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first() : null;
  // calcula sempre o hash para não revelar se o e-mail existe
  const calc = await hashPw(String(b.password || ''), r ? r.pw_salt : newSalt());
  if (!r || !timingEq(calc, r.pw_hash)) { await rateAdd(c.env, key, 900); throw new HttpError(401, 'E-mail ou palavra-passe incorretos.'); }
  if (r.blocked) throw new HttpError(403, 'Esta conta foi bloqueada por violar as regras da plataforma.');
  await c.env.DB.prepare('DELETE FROM rate WHERE key = ?').bind(key).run();
  return { token: await signToken(c.env, r.id), user: userOut(c.env, r) };
});

route('POST', '/api/reset-request', async (c) => {
  const b = await J(c.req); const email = String(b.email || '').trim().toLowerCase();
  if (!isEmail(email)) throw bad('Introduza um e-mail válido.');
  if (!c.env.RESEND_API_KEY) throw new HttpError(501, 'A recuperação por e-mail ainda não está ativada neste servidor. Peça um link de recuperação ao administrador.');
  await rateLimit(c.env, 'reset:' + email, 3, 3600, 'Já pediu vários links. Aguarde um pouco.');
  const u = await c.env.DB.prepare('SELECT id, blocked FROM users WHERE email = ?').bind(email).first();
  if (u && !u.blocked) {
    const link = await makeResetLink(c.env, u.id);
    await sendMail(c.env, email, 'Recuperar palavra-passe — Pemba Bazaar', `<p>Recebemos um pedido para redefinir a sua palavra-passe.</p><p><a href="${link}">Definir nova palavra-passe</a></p><p>O link é válido durante 1 hora. Se não foi você, ignore este e-mail.</p>`);
  }
  return { ok: true };
});

route('POST', '/api/reset-confirm', async (c) => {
  const b = await J(c.req); checkPassword(b.password);
  await rateLimit(c.env, 'rc:' + c.ip, 20, 3600);
  const h = await sha256hex(String(b.token || ''));
  const t = await c.env.DB.prepare('SELECT * FROM reset_tokens WHERE token_hash = ?').bind(h).first();
  if (!t || t.expires_at < now()) throw bad('Este link já expirou ou não é válido. Peça um novo.');
  const salt = newSalt();
  const owner = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(t.user_id).first();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE users SET pw_hash = ?, pw_salt = ? WHERE id = ?').bind(await hashPw(b.password, salt), salt, t.user_id),
    c.env.DB.prepare('DELETE FROM reset_tokens WHERE user_id = ?').bind(t.user_id),
    c.env.DB.prepare('DELETE FROM rate WHERE key = ?').bind('login:' + (owner ? owner.email : ''))
  ]);
  return { ok: true };
});

route('GET', '/api/me', async (c) => ({ user: await authUser(c.env, c.req) }));

route('PATCH', '/api/me', async (c) => {
  const me = await authUser(c.env, c.req); const b = await J(c.req);
  const name = clean(b.name ?? me.name, 60), phone = clean(b.phone ?? me.phone, 20), location = clean(b.location ?? me.location, 80), role = b.role ?? me.role;
  let photo = b.photoURL ?? me.photoURL;
  if (name.length < 2) throw bad('O nome deve ter pelo menos 2 caracteres.');
  if (!isPhone(phone)) throw bad('Introduza um telefone válido.');
  if (location.length < 2) throw bad('Indique a sua localização.');
  if (!ROLES.includes(role)) throw bad('Tipo de conta inválido.');
  if (photo && !String(photo).startsWith(`${c.origin}/api/img/a/${me.uid}`)) throw bad('Fotografia inválida.');
  await c.env.DB.prepare('UPDATE users SET name = ?, phone = ?, location = ?, role = ?, photo_url = ? WHERE id = ?').bind(name, phone, location, role, String(photo || ''), me.uid).run();
  const row = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(me.uid).first();
  return { user: userOut(c.env, row) };
});

// ---------- Imagens (guardadas na própria base de dados D1) ----------
route('POST', '/api/upload', async (c) => {
  const me = await authUser(c.env, c.req);
  const kind = c.url.searchParams.get('kind') === 'avatar' ? 'avatar' : 'product';
  await rateLimit(c.env, 'up:' + me.uid, 60, 3600, 'Enviou demasiadas fotografias. Tente mais tarde.');
  const buf = new Uint8Array(await c.req.arrayBuffer());
  if (buf.length < 100) throw bad('Imagem inválida.');
  if (buf.length > 700 * 1024) throw new HttpError(413, 'A imagem é demasiado grande.');
  if (!(buf[0] === 0xFF && buf[1] === 0xD8 && buf[2] === 0xFF)) throw bad('Formato inválido. Envie uma imagem JPEG.');
  const key = kind === 'avatar' ? `a/${me.uid}` : `p/${me.uid}/${now().toString(36)}${rid().slice(0, 6)}`;
  await c.env.DB.prepare('INSERT INTO images (key, owner_id, data, created_at) VALUES (?, ?, ?, ?) ON CONFLICT(key) DO UPDATE SET data = excluded.data, created_at = excluded.created_at')
    .bind(key, me.uid, toB64(buf), now()).run();
  return { url: `${c.origin}/api/img/${key}${kind === 'avatar' ? '?v=' + now() : ''}` };
});

route('GET', '/api/img/(.+)', async (c, key) => {
  const r = await c.env.DB.prepare('SELECT data FROM images WHERE key = ?').bind(decodeURIComponent(key)).first();
  if (!r) throw new HttpError(404, 'Imagem não encontrada.');
  return new Response(fromB64(r.data), { headers: { 'content-type': 'image/jpeg', 'cache-control': 'public, max-age=31536000, immutable', 'x-content-type-options': 'nosniff' } });
});

// ---------- Produtos ----------
route('GET', '/api/products', async (c) => {
  let me = null; try { me = await authUser(c.env, c.req); } catch { /* público */ }
  const sql = PSEL + (me?.isAdmin ? '' : ' WHERE u.blocked = 0') + ' ORDER BY p.created_at DESC LIMIT 500';
  return { products: (await c.env.DB.prepare(sql).all()).results.map(productOut) };
});

route('GET', '/api/products/:id', async (c, id) => {
  let me = null; try { me = await authUser(c.env, c.req); } catch { /* público */ }
  const r = await c.env.DB.prepare(PSEL + ' WHERE p.id = ?').bind(id).first();
  if (!r || (r.sblocked && !me?.isAdmin)) throw new HttpError(404, 'Anúncio não encontrado.');
  return { product: productOut(r) };
});

route('POST', '/api/products', async (c) => {
  const me = await authUser(c.env, c.req); const b = await J(c.req);
  const p = validProduct(b, me, c.origin);
  await rateLimit(c.env, 'newp:' + me.uid, 20, 3600, 'Publicou muitos anúncios seguidos. Aguarde um pouco.');
  const n = await c.env.DB.prepare('SELECT COUNT(*) AS n FROM products WHERE seller_id = ?').bind(me.uid).first();
  if (n.n >= 100) throw bad('Atingiu o limite de 100 anúncios ativos.');
  const id = 'p' + rid();
  await c.env.DB.prepare('INSERT INTO products (id, seller_id, title, description, category, price, cond, location, contact, images, views, featured, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)')
    .bind(id, me.uid, p.title, p.description, p.category, p.price, p.cond, p.location, p.contact, p.images, now()).run();
  return { id };
});

route('PUT', '/api/products/:id', async (c, id) => {
  const me = await authUser(c.env, c.req); const b = await J(c.req);
  const cur = await c.env.DB.prepare('SELECT seller_id FROM products WHERE id = ?').bind(id).first();
  if (!cur) throw new HttpError(404, 'Anúncio não encontrado.');
  if (cur.seller_id !== me.uid) throw new HttpError(403, 'Sem permissão para editar este anúncio.');
  const p = validProduct(b, me, c.origin);
  await c.env.DB.prepare('UPDATE products SET title = ?, description = ?, category = ?, price = ?, cond = ?, location = ?, contact = ?, images = ? WHERE id = ?')
    .bind(p.title, p.description, p.category, p.price, p.cond, p.location, p.contact, p.images, id).run();
  return { ok: true };
});

route('DELETE', '/api/products/:id', async (c, id) => {
  const me = await authUser(c.env, c.req);
  const cur = await c.env.DB.prepare('SELECT seller_id, images FROM products WHERE id = ?').bind(id).first();
  if (!cur) return { ok: true };
  if (cur.seller_id !== me.uid && !me.isAdmin) throw new HttpError(403, 'Sem permissão para eliminar este anúncio.');
  const stmts = [c.env.DB.prepare('DELETE FROM products WHERE id = ?').bind(id), c.env.DB.prepare('DELETE FROM favorites WHERE product_id = ?').bind(id)];
  for (const u of JSON.parse(cur.images || '[]')) {
    const k = imageKeyOf(u);
    if (k && k.startsWith(`p/${cur.seller_id}/`)) stmts.push(c.env.DB.prepare('DELETE FROM images WHERE key = ?').bind(k));
  }
  await c.env.DB.batch(stmts);
  return { ok: true };
});

route('POST', '/api/products/:id/view', async (c, id) => {
  await rateLimit(c.env, `v:${c.ip}:${id}`, 1, 600, 'ok');
  await c.env.DB.prepare('UPDATE products SET views = views + 1 WHERE id = ?').bind(id).run();
  return { ok: true };
});

route('POST', '/api/products/:id/feature', async (c, id) => {
  const me = await authUser(c.env, c.req); needAdmin(me); const b = await J(c.req);
  await c.env.DB.prepare('UPDATE products SET featured = ? WHERE id = ?').bind(b.on ? 1 : 0, id).run();
  return { ok: true };
});

// ---------- Favoritos ----------
route('GET', '/api/favorites', async (c) => {
  const me = await authUser(c.env, c.req);
  return { ids: (await c.env.DB.prepare('SELECT product_id FROM favorites WHERE user_id = ? ORDER BY created_at DESC').bind(me.uid).all()).results.map(r => r.product_id) };
});
route('POST', '/api/favorites/:pid', async (c, pid) => {
  const me = await authUser(c.env, c.req);
  const had = await c.env.DB.prepare('SELECT 1 AS x FROM favorites WHERE user_id = ? AND product_id = ?').bind(me.uid, pid).first();
  if (had) { await c.env.DB.prepare('DELETE FROM favorites WHERE user_id = ? AND product_id = ?').bind(me.uid, pid).run(); return { on: false }; }
  if (!await c.env.DB.prepare('SELECT 1 AS x FROM products WHERE id = ?').bind(pid).first()) throw new HttpError(404, 'Anúncio não encontrado.');
  await c.env.DB.prepare('INSERT INTO favorites (user_id, product_id, created_at) VALUES (?, ?, ?)').bind(me.uid, pid, now()).run();
  return { on: true };
});

// ---------- Conversas ----------
route('POST', '/api/chats', async (c) => {
  const me = await authUser(c.env, c.req); const b = await J(c.req);
  const p = await c.env.DB.prepare(PSEL + ' WHERE p.id = ?').bind(String(b.productId || '')).first();
  if (!p || p.sblocked) throw new HttpError(404, 'Anúncio não encontrado.');
  if (p.seller_id === me.uid) throw bad('Não pode conversar consigo próprio.');
  const id = `${p.id}_${me.uid}`;
  const imgs = JSON.parse(p.images || '[]');
  await c.env.DB.prepare('INSERT OR IGNORE INTO chats (id, buyer_id, seller_id, product_id, product_title, product_image, product_price, last_message, last_at, last_sender_id, unread_buyer, unread_seller, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, ?)')
    .bind(id, me.uid, p.seller_id, p.id, p.title, imgs[0] || '', p.price, '', now(), '', now()).run();
  return { chat: chatOut(await c.env.DB.prepare(CSEL + ' WHERE c.id = ?').bind(id).first()) };
});

route('GET', '/api/chats', async (c) => {
  const me = await authUser(c.env, c.req);
  const rows = (await c.env.DB.prepare(CSEL + ' WHERE c.buyer_id = ? OR c.seller_id = ? ORDER BY c.last_at DESC LIMIT 200').bind(me.uid, me.uid).all()).results;
  return { chats: rows.map(chatOut) };
});

route('GET', '/api/chats/:id/messages', async (c, id) => {
  const me = await authUser(c.env, c.req); await getChatFor(c.env, id, me);
  const after = Number(c.url.searchParams.get('after'));
  let rows;
  if (Number.isFinite(after) && after > 0) rows = (await c.env.DB.prepare('SELECT * FROM messages WHERE chat_id = ? AND id > ? ORDER BY id ASC LIMIT 200').bind(id, after).all()).results;
  else rows = (await c.env.DB.prepare('SELECT * FROM (SELECT * FROM messages WHERE chat_id = ? ORDER BY id DESC LIMIT 200) ORDER BY id ASC').bind(id).all()).results;
  return { messages: rows.map(m => ({ id: m.id, senderId: m.sender_id, text: m.text, createdAt: m.created_at })) };
});

route('POST', '/api/chats/:id/messages', async (c, id) => {
  const me = await authUser(c.env, c.req); const chat = await getChatFor(c.env, id, me); const b = await J(c.req);
  const text = clean(b.text, 1000); if (!text) throw bad('Mensagem vazia.');
  await rateLimit(c.env, 'msg:' + me.uid, 30, 60, 'Está a enviar mensagens depressa demais. Aguarde um momento.');
  const mineIsBuyer = chat.buyer_id === me.uid, t = now();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO messages (chat_id, sender_id, text, created_at) VALUES (?, ?, ?, ?)').bind(id, me.uid, text, t),
    c.env.DB.prepare(`UPDATE chats SET last_message = ?, last_at = ?, last_sender_id = ?, ${mineIsBuyer ? 'unread_seller = unread_seller + 1' : 'unread_buyer = unread_buyer + 1'} WHERE id = ?`).bind(text.slice(0, 120), t, me.uid, id)
  ]);
  return { ok: true };
});

route('POST', '/api/chats/:id/read', async (c, id) => {
  const me = await authUser(c.env, c.req); const chat = await getChatFor(c.env, id, me);
  await c.env.DB.prepare(`UPDATE chats SET ${chat.buyer_id === me.uid ? 'unread_buyer' : 'unread_seller'} = 0 WHERE id = ?`).bind(id).run();
  return { ok: true };
});

// ---------- Denúncias ----------
route('POST', '/api/reports', async (c) => {
  const me = await authUser(c.env, c.req); const b = await J(c.req);
  if (b.targetType !== 'product' && b.targetType !== 'user') throw bad('Denúncia inválida.');
  const reason = clean(b.reason, 60); if (!reason) throw bad('Indique o motivo.');
  await rateLimit(c.env, 'rep:' + me.uid, 10, 3600, 'Enviou muitas denúncias seguidas. Aguarde um pouco.');
  await c.env.DB.prepare('INSERT INTO reports (id, target_type, target_id, target_title, target_owner_id, reason, details, reporter_id, reporter_name, status, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind('r' + rid(), b.targetType, clean(b.targetId, 80), clean(b.targetTitle, 120), clean(b.targetOwnerId, 80), reason, clean(b.details, 500), me.uid, me.name, 'pendente', now()).run();
  return { ok: true };
});
const reportOut = r => ({ id: r.id, targetType: r.target_type, targetId: r.target_id, targetTitle: r.target_title, targetOwnerId: r.target_owner_id, reason: r.reason, details: r.details, reporterId: r.reporter_id, reporterName: r.reporter_name, status: r.status, createdAt: r.created_at });
route('GET', '/api/reports', async (c) => {
  const me = await authUser(c.env, c.req); needAdmin(me);
  return { reports: (await c.env.DB.prepare('SELECT * FROM reports ORDER BY created_at DESC LIMIT 300').all()).results.map(reportOut) };
});
route('PATCH', '/api/reports/:id', async (c, id) => {
  const me = await authUser(c.env, c.req); needAdmin(me); const b = await J(c.req);
  if (b.status !== 'pendente' && b.status !== 'resolvida') throw bad('Estado inválido.');
  await c.env.DB.prepare('UPDATE reports SET status = ? WHERE id = ?').bind(b.status, id).run();
  return { ok: true };
});
route('DELETE', '/api/reports/:id', async (c, id) => {
  const me = await authUser(c.env, c.req); needAdmin(me);
  await c.env.DB.prepare('DELETE FROM reports WHERE id = ?').bind(id).run();
  return { ok: true };
});

// ---------- Administração ----------
route('GET', '/api/admin/users', async (c) => {
  const me = await authUser(c.env, c.req); needAdmin(me);
  return { users: (await c.env.DB.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 1000').all()).results.map(r => userOut(c.env, r)) };
});
route('POST', '/api/admin/users/:id/block', async (c, id) => {
  const me = await authUser(c.env, c.req); needAdmin(me); const b = await J(c.req);
  if (id === me.uid) throw bad('Não pode bloquear a sua própria conta.');
  const u = await c.env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(id).first();
  if (!u) throw new HttpError(404, 'Utilizador não encontrado.');
  if (adminEmails(c.env).includes(u.email)) throw bad('Não pode bloquear um administrador.');
  await c.env.DB.prepare('UPDATE users SET blocked = ? WHERE id = ?').bind(b.on ? 1 : 0, id).run();
  return { ok: true };
});
route('POST', '/api/admin/users/:id/reset-link', async (c, id) => {
  const me = await authUser(c.env, c.req); needAdmin(me);
  if (!await c.env.DB.prepare('SELECT 1 AS x FROM users WHERE id = ?').bind(id).first()) throw new HttpError(404, 'Utilizador não encontrado.');
  return { url: await makeResetLink(c.env, id) };
});
route('GET', '/api/admin/stats', async (c) => {
  const me = await authUser(c.env, c.req); needAdmin(me);
  const one = async sql => (await c.env.DB.prepare(sql).first()).n || 0;
  return {
    users: await one('SELECT COUNT(*) AS n FROM users'), blocked: await one('SELECT COUNT(*) AS n FROM users WHERE blocked = 1'),
    products: await one('SELECT COUNT(*) AS n FROM products'), featured: await one('SELECT COUNT(*) AS n FROM products WHERE featured = 1'),
    views: await one('SELECT COALESCE(SUM(views), 0) AS n FROM products'), reports: await one('SELECT COUNT(*) AS n FROM reports'),
    pendingReports: await one("SELECT COUNT(*) AS n FROM reports WHERE status = 'pendente'")
  };
});

route('GET', '/api/categories', async (c) => {
  const r = await c.env.DB.prepare("SELECT value FROM settings WHERE key = 'categories'").first();
  return { list: r ? JSON.parse(r.value) : null };
});
route('PUT', '/api/categories', async (c) => {
  const me = await authUser(c.env, c.req); needAdmin(me); const b = await J(c.req);
  if (!Array.isArray(b.list) || b.list.length < 1 || b.list.length > 40) throw bad('Lista de categorias inválida.');
  const list = b.list.map(x => ({ id: clean(x.id, 40).replace(/[^a-z0-9-]/gi, '').toLowerCase(), name: clean(x.name, 40), icon: clean(x.icon, 8) || '📦' }));
  if (list.some(x => !x.id || x.name.length < 2) || new Set(list.map(x => x.id)).size !== list.length) throw bad('Categorias inválidas ou repetidas.');
  await c.env.DB.prepare("INSERT INTO settings (key, value) VALUES ('categories', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value").bind(JSON.stringify(list)).run();
  return { ok: true };
});

// ---------- Entrada ----------
function corsHeaders(env, req) {
  const allowed = String(env.ALLOWED_ORIGIN || '*').split(',').map(s => s.trim()).filter(Boolean);
  const o = req.headers.get('origin') || '';
  const val = allowed.includes('*') ? '*' : (allowed.includes(o) ? o : allowed[0] || '');
  return { 'access-control-allow-origin': val, 'access-control-allow-headers': 'authorization, content-type', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS', 'access-control-max-age': '86400', vary: 'origin' };
}

export default {
  async fetch(req, env) {
    const cors = corsHeaders(env, req);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(req.url);
    try {
      for (const [method, re, fn] of routes) {
        if (method !== req.method) continue;
        const m = re.exec(url.pathname); if (!m) continue;
        const ctx = { req, env, url, origin: url.origin, ip: req.headers.get('cf-connecting-ip') || 'local' };
        const out = await fn(ctx, ...m.slice(1));
        if (out instanceof Response) { const h = new Headers(out.headers); Object.entries(cors).forEach(([k, v]) => h.set(k, v)); return new Response(out.body, { status: out.status, headers: h }); }
        return new Response(JSON.stringify(out), { status: 200, headers: { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
      }
      throw new HttpError(404, 'Não encontrado.');
    } catch (e) {
      const status = e instanceof HttpError ? e.status : 500;
      if (!(e instanceof HttpError)) console.error(e);
      return new Response(JSON.stringify({ error: e instanceof HttpError ? e.message : 'Erro interno do servidor.' }), { status, headers: { ...cors, 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' } });
    }
  }
};
