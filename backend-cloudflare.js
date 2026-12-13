// Backend REAL: API no Cloudflare Worker (worker.js) com base de dados D1.
import { apiUrl } from './config.js';
import { DEFAULT_CATEGORIES } from './constants.js';

const API = String(apiUrl).trim().replace(/\/+$/, '');
const TKEY = 'pb_token';
const getTok = () => { try { return localStorage.getItem(TKEY); } catch { return null; } };
const setTok = t => { try { t ? localStorage.setItem(TKEY, t) : localStorage.removeItem(TKEY); } catch { /* ignora */ } };

// ---------- Sessão ----------
const authCbs = new Set();
let ready = false, lastUser = null;
const emit = u => { ready = true; lastUser = u; authCbs.forEach(cb => cb(u)); };

async function api(method, path, body) {
  const headers = {}; const tok = getTok(); if (tok) headers.authorization = 'Bearer ' + tok;
  let payload;
  if (typeof Blob !== 'undefined' && body instanceof Blob) { headers['content-type'] = 'image/jpeg'; payload = body; }
  else if (body !== undefined) { headers['content-type'] = 'application/json'; payload = JSON.stringify(body); }
  let res;
  try { res = await fetch(API + path, { method, headers, body: payload }); }
  catch { throw new Error('Sem ligação ao servidor. Verifique a internet e tente novamente.'); }
  let data = null; try { data = await res.json(); } catch { /* sem corpo */ }
  if (!res.ok) {
    if ((res.status === 401 || res.status === 403) && tok && path !== '/api/login' && /sess|bloquead/i.test(data?.error || '')) { setTok(null); emit(null); }
    throw new Error(data?.error || `Erro no servidor (${res.status}).`);
  }
  return data;
}

(async () => {
  if (!getTok()) return emit(null);
  try { emit((await api('GET', '/api/me')).user); }
  catch (e) { if (!getTok()) emit(null); else emit(null); }
})();

// ---------- Atualização automática (consulta periódica) ----------
const kicks = new Set();
const kickAll = () => kicks.forEach(k => k());
function poller(run, fast = 3500, slow = 15000) {
  let stopped = false, timer = null, busy = false;
  const tick = async () => {
    if (stopped) return;
    if (!busy && getTok()) { busy = true; try { await run(); } catch { /* tenta de novo no próximo ciclo */ } busy = false; }
    timer = setTimeout(tick, document.hidden ? slow : fast);
  };
  const kick = () => { clearTimeout(timer); tick(); };
  const onVis = () => { if (!document.hidden) kick(); };
  kicks.add(kick); document.addEventListener('visibilitychange', onVis);
  tick();
  return () => { stopped = true; clearTimeout(timer); kicks.delete(kick); document.removeEventListener('visibilitychange', onVis); };
}

const B = {
  mode: 'cloudflare',
  imageOpts: { max: 900, q: 0.72, maxImages: 5, avatarMax: 200, avatarQ: 0.75 },

  onAuth(cb) { authCbs.add(cb); if (ready) setTimeout(() => cb(lastUser), 0); return () => authCbs.delete(cb); },
  async register(d) { const r = await api('POST', '/api/register', d); setTok(r.token); emit(r.user); return r.user; },
  async login(email, password) { const r = await api('POST', '/api/login', { email, password }); setTok(r.token); emit(r.user); return r.user; },
  async logout() { setTok(null); emit(null); },
  async resetPassword(email) { await api('POST', '/api/reset-request', { email }); return {}; },
  async confirmReset(token, password) { await api('POST', '/api/reset-confirm', { token, password }); },
  async updateUser(uid, data) {
    const r = await api('PATCH', '/api/me', data);
    emit(r.user);
  },
  async uploadImage(path, blob) {
    const kind = String(path).startsWith('avatars/') ? 'avatar' : 'product';
    return (await api('POST', '/api/upload?kind=' + kind, blob)).url;
  },

  // ---------- Produtos ----------
  async listProducts() { return (await api('GET', '/api/products')).products; },
  async getProduct(id) { try { return (await api('GET', '/api/products/' + encodeURIComponent(id))).product; } catch (e) { if (/não encontrado/i.test(e.message)) return null; throw e; } },
  async createProduct(data) { return (await api('POST', '/api/products', data)).id; },
  async updateProduct(id, data) { await api('PUT', '/api/products/' + encodeURIComponent(id), data); },
  async deleteProduct(id) { await api('DELETE', '/api/products/' + encodeURIComponent(id)); },
  async addView(id) { try { await api('POST', `/api/products/${encodeURIComponent(id)}/view`); } catch { /* ignora */ } },
  async setFeatured(id, on) { await api('POST', `/api/products/${encodeURIComponent(id)}/feature`, { on: !!on }); },
  async syncSellerInfo() { /* o servidor lê sempre o nome/foto atuais do vendedor */ },

  // ---------- Favoritos ----------
  async listFavorites() { return (await api('GET', '/api/favorites')).ids; },
  async toggleFavorite(uid, pid) { return (await api('POST', '/api/favorites/' + encodeURIComponent(pid))).on; },

  // ---------- Conversas ----------
  async openChat({ product }) { return (await api('POST', '/api/chats', { productId: product.id })).chat; },
  listenChats(uid, cb) {
    let last = null;
    return poller(async () => {
      const list = (await api('GET', '/api/chats')).chats; const s = JSON.stringify(list);
      if (s !== last) { last = s; cb(list); }
    }, 5000, 20000);
  },
  listenMessages(cid, cb) {
    let msgs = [], lastId = 0, first = true;
    return poller(async () => {
      let res;
      try { res = (await api('GET', `/api/chats/${encodeURIComponent(cid)}/messages` + (lastId ? '?after=' + lastId : ''))).messages; }
      catch (e) { if (first) { first = false; cb([]); } throw e; }
      if (first) { first = false; msgs = res; if (res.length) lastId = res[res.length - 1].id; cb(msgs.slice()); return; }
      if (res.length) { msgs = msgs.concat(res.filter(m => !msgs.some(x => x.id === m.id))); lastId = res[res.length - 1].id; cb(msgs.slice()); }
    }, 2500, 15000);
  },
  async sendMessage(cid, senderId, otherId, text) { await api('POST', `/api/chats/${encodeURIComponent(cid)}/messages`, { text }); kickAll(); },
  async markRead(cid) { await api('POST', `/api/chats/${encodeURIComponent(cid)}/read`); kickAll(); },

  // ---------- Denúncias ----------
  async createReport(r) { await api('POST', '/api/reports', r); },
  async listReports() { return (await api('GET', '/api/reports')).reports; },
  async setReportStatus(id, status) { await api('PATCH', '/api/reports/' + encodeURIComponent(id), { status }); },
  async deleteReport(id) { await api('DELETE', '/api/reports/' + encodeURIComponent(id)); },

  // ---------- Administração ----------
  async listUsers() { return (await api('GET', '/api/admin/users')).users; },
  async setBlocked(uid, on) { await api('POST', `/api/admin/users/${encodeURIComponent(uid)}/block`, { on: !!on }); },
  async adminResetLink(uid) { return (await api('POST', `/api/admin/users/${encodeURIComponent(uid)}/reset-link`)).url; },
  async getCategories() { try { const l = (await api('GET', '/api/categories')).list; return Array.isArray(l) && l.length ? l : DEFAULT_CATEGORIES; } catch { return DEFAULT_CATEGORIES; } },
  async saveCategories(list) { await api('PUT', '/api/categories', { list }); },
  async stats() { return api('GET', '/api/admin/stats'); }
};

export default B;
