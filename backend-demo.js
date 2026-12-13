// Backend de DEMONSTRAÇÃO: guarda tudo no localStorage do navegador.
// Tem a mesma interface do backend-cloudflare.js. Não é seguro: serve apenas para testar.
import { DEFAULT_CATEGORIES, clean } from './constants.js';

const KEY = 'pb_demo_db_v1';
const SKEY = 'pb_demo_session';
const bus = new EventTarget();
const H = 3600e3;
const rid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4);
const clone = v => (v === undefined ? v : JSON.parse(JSON.stringify(v)));

function svgImg(emoji, c1, c2) {
  const s = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs><rect width="400" height="300" fill="url(#g)"/><text x="200" y="185" font-size="120" text-anchor="middle">${emoji}</text></svg>`;
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(s);
}

function seed() {
  const now = Date.now();
  const users = {
    admin: { uid: 'admin', name: 'Administrador', email: 'admin@pembabazaar.demo', password: 'admin123', phone: '+244 900 000 000', role: 'ambos', location: 'Luanda', photoURL: '', blocked: false, isAdmin: true, createdAt: now - 90 * 24 * H },
    maria: { uid: 'maria', name: 'Maria Fernandes', email: 'maria@demo.ao', password: 'demo1234', phone: '+244 923 111 222', role: 'ambos', location: 'Luanda', photoURL: '', blocked: false, createdAt: now - 60 * 24 * H },
    joao: { uid: 'joao', name: 'João Mateus', email: 'joao@demo.ao', password: 'demo1234', phone: '+244 912 333 444', role: 'vendedor', location: 'Benguela', photoURL: '', blocked: false, createdAt: now - 45 * 24 * H },
    ana: { uid: 'ana', name: 'Ana Pereira', email: 'ana@demo.ao', password: 'demo1234', phone: '+244 935 555 666', role: 'comprador', location: 'Huambo', photoURL: '', blocked: false, createdAt: now - 20 * 24 * H }
  };
  const P = (id, seller, title, category, price, condition, location, emoji, c1, c2, views, featured, hoursAgo, description) => ({
    id, sellerId: seller, sellerName: users[seller].name, sellerPhoto: '', title, category, price, condition, location,
    contact: users[seller].phone, images: [svgImg(emoji, c1, c2)], views, featured, createdAt: now - hoursAgo * H, description
  });
  const list = [
    P('p_iphone', 'maria', 'iPhone 13 128GB', 'telemoveis', 250000, 'usado', 'Luanda', '📱', '#6366f1', '#a855f7', 120, true, 5, 'iPhone 13 em excelente estado, bateria a 91%. Acompanha carregador e capa. Sem riscos no ecrã.'),
    P('p_galaxy', 'joao', 'Samsung Galaxy A54 (novo, na caixa)', 'telemoveis', 185000, 'novo', 'Benguela', '📲', '#0ea5e9', '#2563eb', 54, false, 12, 'Galaxy A54 5G novo, selado, 128GB. Garantia de 1 ano.'),
    P('p_hp', 'maria', 'Portátil HP 15 Core i5 8GB/256GB SSD', 'computadores', 320000, 'usado', 'Luanda', '💻', '#14b8a6', '#0f766e', 87, true, 30, 'Portátil HP em ótimo estado, ideal para estudo e escritório. Windows 11 instalado.'),
    P('p_nike', 'joao', 'Ténis Nike Air Max (tamanho 42)', 'calcados', 45000, 'novo', 'Huambo', '👟', '#f97316', '#ef4444', 33, false, 50, 'Ténis originais, nunca usados. Tamanho 42.'),
    P('p_hilux', 'joao', 'Toyota Hilux 2016 diesel 4x4', 'automoveis', 18500000, 'usado', 'Luanda', '🚙', '#475569', '#0f172a', 300, true, 72, 'Hilux 2016, 98.000 km, manutenção em dia, documentos regularizados. Aceita-se avaliação mecânica.'),
    P('p_yamaha', 'maria', 'Moto Yamaha 125cc', 'motorizadas', 950000, 'usado', 'Cabinda', '🏍️', '#dc2626', '#7f1d1d', 41, false, 80, 'Moto económica e fiável, pneus novos.'),
    P('p_t2', 'joao', 'Apartamento T2 em Talatona', 'imoveis', 35000000, 'usado', 'Luanda', '🏠', '#0891b2', '#164e63', 150, false, 96, 'T2 com 2 casas de banho, cozinha equipada, condomínio fechado com segurança 24h.'),
    P('p_frigo', 'maria', 'Frigorífico Samsung 300L', 'eletrodomesticos', 380000, 'novo', 'Malanje', '🧊', '#38bdf8', '#0369a1', 22, false, 110, 'Frigorífico combinado, classe A+, garantia de 2 anos.'),
    P('p_sofa', 'joao', 'Sofá de 3 lugares em tecido', 'moveis', 120000, 'usado', 'Huíla', '🛋️', '#a16207', '#78350f', 18, false, 130, 'Sofá confortável, tecido cinzento, muito bem conservado.'),
    P('p_beleza', 'maria', 'Kit de maquilhagem profissional', 'beleza', 22000, 'novo', 'Luanda', '💄', '#ec4899', '#9d174d', 60, false, 150, 'Kit completo com paleta de sombras, bases e pincéis.'),
    P('p_bola', 'joao', 'Bicicleta de montanha aro 26', 'desporto', 85000, 'usado', 'Benguela', '🚲', '#22c55e', '#166534', 27, false, 170, 'Bicicleta com 21 velocidades, travões novos.'),
    P('p_mel', 'maria', 'Mel puro de abelha (1 litro)', 'alimentacao', 8000, 'novo', 'Huíla', '🍯', '#f59e0b', '#b45309', 15, false, 190, 'Mel 100% natural, direto do produtor.')
  ];
  const products = Object.fromEntries(list.map(p => [p.id, p]));
  const cid = 'p_iphone_ana';
  const chats = {
    [cid]: {
      id: cid, participants: ['ana', 'maria'], buyerId: 'ana', sellerId: 'maria', productId: 'p_iphone', productTitle: 'iPhone 13 128GB',
      productImage: products.p_iphone.images[0], productPrice: 250000, buyerName: 'Ana Pereira', buyerPhoto: '', sellerName: 'Maria Fernandes', sellerPhoto: '',
      lastMessage: 'Aceita 230.000 Kz?', lastAt: now - 20 * 60e3, lastSenderId: 'ana', unread: { ana: 0, maria: 1 }
    }
  };
  const messages = {
    [cid]: [
      { id: rid(), senderId: 'ana', text: 'Boa tarde! O iPhone ainda está disponível?', createdAt: now - 3 * H },
      { id: rid(), senderId: 'maria', text: 'Boa tarde, Ana! Sim, está disponível.', createdAt: now - 2.9 * H },
      { id: rid(), senderId: 'ana', text: 'Aceita 230.000 Kz?', createdAt: now - 20 * 60e3 }
    ]
  };
  return {
    users, products, chats, messages, favorites: { ana: ['p_hp'] },
    reports: { r1: { id: 'r1', targetType: 'product', targetId: 'p_nike', targetTitle: 'Ténis Nike Air Max (tamanho 42)', targetOwnerId: 'joao', reason: 'Preço enganoso', details: 'O preço parece demasiado baixo para um produto original.', reporterId: 'ana', reporterName: 'Ana Pereira', status: 'pendente', createdAt: now - 5 * H } },
    categories: clone(DEFAULT_CATEGORIES)
  };
}

function persist(d) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); }
  catch { throw new Error('Armazenamento do demo cheio. Use fotos mais pequenas ou reponha o demo.'); }
}
function load() {
  try { const raw = localStorage.getItem(KEY); if (raw) return JSON.parse(raw); } catch { /* ignora */ }
  const d = seed(); try { persist(d); } catch { /* ignora */ } return d;
}
let db = load();
const sync = () => { try { const raw = localStorage.getItem(KEY); if (raw) db = JSON.parse(raw); } catch { /* ignora */ } };
const commit = () => { persist(db); bus.dispatchEvent(new Event('change')); };
window.addEventListener('storage', e => { if (e.key === KEY) { sync(); bus.dispatchEvent(new Event('change')); } });

// ---------- Sessão ----------
const authCbs = new Set();
const sessionUid = () => { try { return sessionStorage.getItem(SKEY); } catch { return null; } };
const pub = u => { if (!u) return null; const { password, ...rest } = u; return { ...clone(rest), isAdmin: !!u.isAdmin }; };
const currentUser = () => { const u = db.users[sessionUid()]; return u && !u.blocked ? pub(u) : null; };
const emitAuth = () => { const u = currentUser(); authCbs.forEach(cb => cb(u)); };
function requireUser() { sync(); const u = currentUser(); if (!u) throw new Error('Inicie sessão para continuar.'); return u; }
function requireAdmin() { const u = requireUser(); if (!u.isAdmin) throw new Error('Sem permissão.'); return u; }
const ms = v => v || 0;

const PRODUCT_FIELDS = ['title', 'description', 'category', 'price', 'condition', 'location', 'contact', 'images', 'sellerName', 'sellerPhoto'];
const pick = (o, keys) => Object.fromEntries(keys.filter(k => k in o).map(k => [k, o[k]]));

function watch(fn, cb) {
  let last = null;
  const run = () => { let v; try { v = fn(); } catch { return; } const s = JSON.stringify(v); if (s !== last) { last = s; cb(JSON.parse(s)); } };
  run();
  bus.addEventListener('change', run);
  return () => bus.removeEventListener('change', run);
}

const B = {
  mode: 'demo',
  imageOpts: { max: 800, q: 0.6, maxImages: 4, avatarMax: 160, avatarQ: 0.65 },

  onAuth(cb) { authCbs.add(cb); setTimeout(() => cb(currentUser()), 0); return () => authCbs.delete(cb); },
  async register({ name, email, password, phone, role, location }) {
    sync();
    email = String(email).trim().toLowerCase();
    if (Object.values(db.users).some(u => u.email === email)) throw new Error('Este e-mail já está registado.');
    const uid = 'u' + rid();
    db.users[uid] = { uid, name: clean(name, 60), email, password, phone: clean(phone, 20), role, location: clean(location, 80), photoURL: '', blocked: false, createdAt: Date.now() };
    commit(); sessionStorage.setItem(SKEY, uid); emitAuth();
    return pub(db.users[uid]);
  },
  async login(email, password) {
    sync();
    const u = Object.values(db.users).find(x => x.email === String(email).trim().toLowerCase());
    if (!u || u.password !== password) throw new Error('E-mail ou palavra-passe incorretos.');
    if (u.blocked) throw new Error('Esta conta foi bloqueada por violar as regras da plataforma.');
    sessionStorage.setItem(SKEY, u.uid); emitAuth(); return pub(u);
  },
  async logout() { sessionStorage.removeItem(SKEY); emitAuth(); },
  async resetPassword(email) {
    sync();
    // No demo não se envia e-mail; devolve sempre sucesso (não revela se a conta existe).
    return { simulated: true, exists: Object.values(db.users).some(u => u.email === String(email).trim().toLowerCase()) };
  },
  async updateUser(uid, data) {
    const me = requireUser(); if (me.uid !== uid) throw new Error('Sem permissão.');
    Object.assign(db.users[uid], pick(data, ['name', 'phone', 'role', 'location', 'photoURL']));
    commit(); emitAuth();
  },
  async uploadImage(path, blob) {
    requireUser();
    return await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(r.result); r.onerror = () => rej(new Error('Falha ao ler a imagem.')); r.readAsDataURL(blob); });
  },

  // ---------- Produtos ----------
  async listProducts() { sync(); return clone(Object.values(db.products).sort((a, b) => b.createdAt - a.createdAt)); },
  async getProduct(id) { sync(); return clone(db.products[id] || null); },
  async createProduct(data) {
    const me = requireUser();
    const id = 'p' + rid();
    db.products[id] = { ...clone(pick(data, PRODUCT_FIELDS)), id, sellerId: me.uid, createdAt: Date.now(), views: 0, featured: false };
    commit(); return id;
  },
  async updateProduct(id, data) {
    const me = requireUser(); const p = db.products[id];
    if (!p) throw new Error('Anúncio não encontrado.');
    if (p.sellerId !== me.uid) throw new Error('Sem permissão para editar este anúncio.');
    Object.assign(p, clone(pick(data, PRODUCT_FIELDS))); commit();
  },
  async deleteProduct(id) {
    const me = requireUser(); const p = db.products[id];
    if (!p) return;
    if (p.sellerId !== me.uid && !me.isAdmin) throw new Error('Sem permissão para eliminar este anúncio.');
    delete db.products[id];
    Object.values(db.favorites).forEach(a => { const i = a.indexOf(id); if (i >= 0) a.splice(i, 1); });
    commit();
  },
  async addView(id) { sync(); if (db.products[id]) { db.products[id].views = (db.products[id].views || 0) + 1; commit(); } },
  async setFeatured(id, on) { requireAdmin(); if (db.products[id]) { db.products[id].featured = !!on; commit(); } },
  async syncSellerInfo(uid, { name, photo }) {
    const me = requireUser(); if (me.uid !== uid) return;
    Object.values(db.products).filter(p => p.sellerId === uid).forEach(p => { p.sellerName = name; p.sellerPhoto = photo || ''; });
    Object.values(db.chats).forEach(c => { if (c.buyerId === uid) { c.buyerName = name; c.buyerPhoto = photo || ''; } if (c.sellerId === uid) { c.sellerName = name; c.sellerPhoto = photo || ''; } });
    commit();
  },

  // ---------- Favoritos ----------
  async listFavorites(uid) { sync(); return clone(db.favorites[uid] || []); },
  async toggleFavorite(uid, pid) {
    const me = requireUser(); if (me.uid !== uid) throw new Error('Sem permissão.');
    const a = (db.favorites[uid] = db.favorites[uid] || []);
    const i = a.indexOf(pid); if (i >= 0) a.splice(i, 1); else a.push(pid);
    commit(); return i < 0;
  },

  // ---------- Conversas ----------
  async openChat({ product, buyer }) {
    const me = requireUser(); if (me.uid !== buyer.uid) throw new Error('Sem permissão.');
    const p = db.products[product.id]; if (!p) throw new Error('Anúncio não encontrado.');
    if (p.sellerId === me.uid) throw new Error('Não pode conversar consigo próprio.');
    const cid = p.id + '_' + me.uid;
    if (!db.chats[cid]) {
      const seller = db.users[p.sellerId];
      db.chats[cid] = {
        id: cid, participants: [me.uid, p.sellerId], buyerId: me.uid, sellerId: p.sellerId, productId: p.id, productTitle: p.title,
        productImage: p.images?.[0] || '', productPrice: p.price, buyerName: me.name, buyerPhoto: me.photoURL || '',
        sellerName: seller?.name || p.sellerName, sellerPhoto: seller?.photoURL || '', lastMessage: '', lastAt: Date.now(), lastSenderId: '', unread: { [me.uid]: 0, [p.sellerId]: 0 }
      };
      db.messages[cid] = []; commit();
    }
    return clone(db.chats[cid]);
  },
  listenChats(uid, cb) {
    return watch(() => {
      const me = currentUser(); if (!me || me.uid !== uid) return [];
      return Object.values(db.chats).filter(c => c.participants.includes(uid)).sort((a, b) => b.lastAt - a.lastAt);
    }, cb);
  },
  listenMessages(cid, cb) {
    return watch(() => {
      const me = currentUser(); const c = db.chats[cid];
      if (!me || !c || !c.participants.includes(me.uid)) return [];
      return (db.messages[cid] || []).slice().sort((a, b) => a.createdAt - b.createdAt);
    }, cb);
  },
  async sendMessage(cid, senderId, otherId, text) {
    const me = requireUser(); const c = db.chats[cid];
    if (!c || !c.participants.includes(me.uid) || me.uid !== senderId) throw new Error('Sem permissão para esta conversa.');
    text = clean(text, 1000); if (!text) return;
    const t = Date.now();
    (db.messages[cid] = db.messages[cid] || []).push({ id: rid(), senderId, text, createdAt: t });
    c.lastMessage = text.slice(0, 120); c.lastAt = t; c.lastSenderId = senderId;
    c.unread = c.unread || {}; c.unread[otherId] = (c.unread[otherId] || 0) + 1;
    commit();
  },
  async markRead(cid, uid) {
    const me = requireUser(); const c = db.chats[cid];
    if (!c || me.uid !== uid || !c.participants.includes(uid)) return;
    if ((c.unread?.[uid] || 0) === 0) return;
    c.unread[uid] = 0; commit();
  },

  // ---------- Denúncias ----------
  async createReport(r) {
    const me = requireUser(); const id = 'r' + rid();
    db.reports[id] = { id, targetType: r.targetType, targetId: r.targetId, targetTitle: clean(r.targetTitle, 120), targetOwnerId: r.targetOwnerId || '', reason: clean(r.reason, 60), details: clean(r.details, 500), reporterId: me.uid, reporterName: me.name, status: 'pendente', createdAt: Date.now() };
    commit();
  },
  async listReports() { requireAdmin(); return clone(Object.values(db.reports).sort((a, b) => b.createdAt - a.createdAt)); },
  async setReportStatus(id, status) { requireAdmin(); if (db.reports[id]) { db.reports[id].status = status; commit(); } },
  async deleteReport(id) { requireAdmin(); delete db.reports[id]; commit(); },

  // ---------- Administração ----------
  async listUsers() { requireAdmin(); return clone(Object.values(db.users).map(pub).sort((a, b) => b.createdAt - a.createdAt)); },
  async setBlocked(uid, on) {
    const me = requireAdmin(); if (uid === me.uid) throw new Error('Não pode bloquear a sua própria conta.');
    if (db.users[uid]?.isAdmin) throw new Error('Não pode bloquear um administrador.');
    if (db.users[uid]) { db.users[uid].blocked = !!on; commit(); }
  },
  async adminResetLink(uid) { requireAdmin(); return 'https://exemplo.demo/login.html?reset=LINK-SIMULADO-NO-DEMO'; },
  async confirmReset() { throw new Error('A recuperação de palavra-passe é simulada no modo demonstração.'); },
  async getCategories() { sync(); return clone(db.categories?.length ? db.categories : DEFAULT_CATEGORIES); },
  async saveCategories(list) { requireAdmin(); db.categories = clone(list); commit(); },
  async stats() {
    requireAdmin();
    const users = Object.values(db.users), products = Object.values(db.products), reports = Object.values(db.reports);
    return { users: users.length, blocked: users.filter(u => u.blocked).length, products: products.length, featured: products.filter(p => p.featured).length, views: products.reduce((n, p) => n + (p.views || 0), 0), reports: reports.length, pendingReports: reports.filter(r => r.status === 'pendente').length };
  },
  // Só para o demo
  resetDemo() { localStorage.removeItem(KEY); sessionStorage.removeItem(SKEY); }
};

export default B;
