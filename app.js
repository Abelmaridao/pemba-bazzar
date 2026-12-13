// Núcleo partilhado: sessão, cabeçalho/rodapé, utilitários e componentes.
import B, { isDemo, demoReason } from './backend.js';
import { PAYMENT_NOTICE, PROVINCES, REPORT_REASONS, DEFAULT_CATEGORIES, clean, norm, isEmail, isPhone, digits, safeUrl, slug } from './constants.js';

export { B, isDemo, PAYMENT_NOTICE, PROVINCES, REPORT_REASONS, clean, norm, isEmail, isPhone, digits, safeUrl, slug };

export const state = { me: null, favs: new Set(), cats: DEFAULT_CATEGORIES, unread: 0 };

// ---------- Utilitários ----------
export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmtKz = n => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, '.') + ' Kz';
export const params = () => new URLSearchParams(location.search);
export const catOf = id => state.cats.find(c => c.id === id) || { id, name: id || 'Outros', icon: '📦' };
export const page = () => document.body.dataset.page || '';

export function timeAgo(t) {
  const s = Math.max(0, (Date.now() - t) / 1000);
  if (s < 60) return 'agora mesmo';
  const m = s / 60; if (m < 60) return `há ${Math.floor(m)} min`;
  const h = m / 60; if (h < 24) return `há ${Math.floor(h)} h`;
  const d = h / 24; if (d < 30) { const n = Math.floor(d); return `há ${n} ${n === 1 ? 'dia' : 'dias'}`; }
  return new Date(t).toLocaleDateString('pt-PT');
}
export const pad = n => String(n).padStart(2, '0');
export const fmtClock = t => { const d = new Date(t); return `${pad(d.getHours())}:${pad(d.getMinutes())}`; };
export function fmtStamp(t) {
  const d = new Date(t), n = new Date();
  return d.toDateString() === n.toDateString() ? fmtClock(t) : `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${fmtClock(t)}`;
}
export const fmtDay = t => {
  const d = new Date(t), n = new Date(), y = new Date(Date.now() - 864e5);
  if (d.toDateString() === n.toDateString()) return 'Hoje';
  if (d.toDateString() === y.toDateString()) return 'Ontem';
  return d.toLocaleDateString('pt-PT', { day: 'numeric', month: 'long', year: 'numeric' });
};
export const fmtDate = t => (t ? new Date(t).toLocaleDateString('pt-PT') : '—');

export function avatar(photo, name, size = 40) {
  const url = safeUrl(photo);
  const st = `width:${size}px;height:${size}px;font-size:${Math.round(size * 0.42)}px`;
  if (url) return `<img class="avatar" style="${st}" src="${esc(url)}" alt="${esc(name)}">`;
  const ch = (String(name || '?').trim()[0] || '?').toUpperCase();
  let h = 0; for (const c of String(name)) h = (h * 31 + c.charCodeAt(0)) % 360;
  return `<span class="avatar ph" style="${st};background:hsl(${h} 45% 42%)">${esc(ch)}</span>`;
}

export const waLink = phone => {
  let d = digits(phone); if (d.length === 9) d = '244' + d;
  return `https://wa.me/${d}`;
};

export function toast(msg, type = 'ok') {
  let box = $('#toasts'); if (!box) { box = document.createElement('div'); box.id = 'toasts'; document.body.append(box); }
  const t = document.createElement('div'); t.className = 'toast ' + type; t.setAttribute('role', 'status'); t.textContent = msg;
  box.append(t); setTimeout(() => t.classList.add('out'), 3200); setTimeout(() => t.remove(), 3700);
}

export function modal(html, { onClose } = {}) {
  const el = document.createElement('div'); el.className = 'modal-back';
  el.innerHTML = `<div class="modal" role="dialog" aria-modal="true">${html}</div>`;
  const close = () => { el.remove(); document.removeEventListener('keydown', onKey); onClose?.(); };
  const onKey = e => { if (e.key === 'Escape') close(); };
  el.addEventListener('mousedown', e => { if (e.target === el) close(); });
  el.addEventListener('click', e => { if (e.target.closest('[data-close]')) close(); });
  document.addEventListener('keydown', onKey);
  document.body.append(el);
  el.querySelector('input,textarea,select,button.btn')?.focus();
  return { el, close };
}

export const confirmBox = (msg, okLabel = 'Confirmar', danger = true) => new Promise(res => {
  let done = false;
  const m = modal(`<h3>Confirmar</h3><p>${esc(msg)}</p><div class="row end"><button class="btn ghost" data-close>Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" id="cb-ok">${esc(okLabel)}</button></div>`, { onClose: () => { if (!done) res(false); } });
  m.el.querySelector('#cb-ok').onclick = () => { done = true; m.close(); res(true); };
});

export function skeletonGrid(n = 8) {
  return `<div class="grid">${Array.from({ length: n }, () => '<div class="card skel"><div class="thumb"></div><div class="info"><i></i><i class="s"></i></div></div>').join('')}</div>`;
}

export function productCard(p) {
  const img = safeUrl(p.images?.[0]);
  const on = state.favs.has(p.id);
  const href = `product.html?id=${encodeURIComponent(p.id)}`;
  return `<article class="card prod">
    <a href="${href}" class="thumb">${img ? `<img loading="lazy" src="${esc(img)}" alt="${esc(p.title)}">` : '<div class="noimg">📦</div>'}
      ${p.featured ? '<span class="tag feat">⭐ Destaque</span>' : ''}<span class="tag cond ${p.condition === 'novo' ? 'novo' : 'usado'}">${p.condition === 'novo' ? 'Novo' : 'Usado'}</span></a>
    <button class="fav ${on ? 'on' : ''}" data-fav="${esc(p.id)}" aria-label="Guardar nos favoritos" title="Favoritos">♥</button>
    <div class="info"><a href="${href}" class="title">${esc(p.title)}</a><div class="price">${fmtKz(p.price)}</div>
    <div class="meta">📍 ${esc(p.location)} · ${timeAgo(p.createdAt)}</div></div></article>`;
}

export function emptyState(icon, title, text, action = '') {
  return `<div class="empty"><div class="ico">${icon}</div><h3>${esc(title)}</h3><p>${esc(text)}</p>${action}</div>`;
}

export const paymentNotice = () => `<div class="pay-notice">ℹ️ <span>${esc(PAYMENT_NOTICE)}</span></div>`;

export async function compressImage(file, { max = 1000, q = 0.78, square = false } = {}) {
  if (!/^image\/(jpeg|png|webp|gif)$/.test(file.type)) throw new Error('Formato não suportado. Use JPG, PNG ou WebP.');
  if (file.size > 12 * 1024 * 1024) throw new Error('Imagem demasiado grande (máx. 12 MB).');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Não foi possível ler a imagem.')); i.src = url; });
    let sx = 0, sy = 0, sw = img.width, sh = img.height;
    if (square) { const m = Math.min(sw, sh); sx = (sw - m) / 2; sy = (sh - m) / 2; sw = sh = m; }
    const r = Math.min(1, max / Math.max(sw, sh));
    const w = Math.max(1, Math.round(sw * r)), h = Math.max(1, Math.round(sh * r));
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, w, h); x.drawImage(img, sx, sy, sw, sh, 0, 0, w, h);
    return await new Promise((res, rej) => c.toBlob(b => (b ? res(b) : rej(new Error('Falha ao processar a imagem.'))), 'image/jpeg', q));
  } finally { URL.revokeObjectURL(url); }
}

export function safeNext(n) { return /^[A-Za-z0-9_-]+\.html([?#][^\s]*)?$/.test(n || '') ? n : 'index.html'; }
const currentPage = () => (location.pathname.split('/').pop() || 'index.html') + location.search + location.hash;
export const goLogin = () => location.assign('login.html?next=' + encodeURIComponent(currentPage()));

// ---------- Denúncias ----------
export function openReport({ targetType, targetId, targetTitle, targetOwnerId }) {
  if (!state.me) return goLogin();
  if (targetType === 'user' && targetId === state.me.uid) return toast('Não pode denunciar a sua própria conta.', 'err');
  const m = modal(`<h3>🚩 Denunciar ${targetType === 'product' ? 'anúncio' : 'utilizador'}</h3>
    <p class="muted">${esc(targetTitle)}</p>
    <form id="rep-form" novalidate>
      <label>Motivo<select name="reason" required>${REPORT_REASONS.map(r => `<option>${esc(r)}</option>`).join('')}</select></label>
      <label>Detalhes (opcional)<textarea name="details" maxlength="500" rows="4" placeholder="Explique o que aconteceu…"></textarea></label>
      <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn danger">Enviar denúncia</button></div>
    </form>`);
  $('#rep-form', m.el).onsubmit = async e => {
    e.preventDefault(); const f = e.target; const btn = $('button.danger', f); btn.disabled = true;
    try {
      await B.createReport({ targetType, targetId, targetTitle, targetOwnerId, reason: f.reason.value, details: f.details.value });
      m.close(); toast('Denúncia enviada. Obrigado por ajudar a manter a plataforma segura.');
    } catch (err) { toast(err.message, 'err'); btn.disabled = false; }
  };
}

// ---------- Cabeçalho, rodapé, navegação ----------
function badge() { return `<b class="badge" data-unread ${state.unread ? '' : 'hidden'}>${state.unread > 99 ? '99+' : state.unread}</b>`; }

function renderChrome() {
  const { me } = state, pg = page();
  const q = params().get('q') || '';
  const banner = isDemo ? `<div class="demo-banner">🧪 <b>Modo demonstração</b> — ${demoReason === 'noconfig' ? 'o servidor Cloudflare ainda não está configurado (veja o README). ' : ''}os dados ficam só neste navegador.
    <a href="#" id="reset-demo">Repor dados</a>${demoReason === 'forced' ? ' · <a href="#" id="leave-demo">Sair do demo</a>' : ''}</div>` : '';
  const userArea = me ? `
    <div class="usermenu"><button class="avatar-btn" id="umbtn" aria-haspopup="true" aria-label="Menu da conta">${avatar(me.photoURL, me.name, 38)}</button>
      <div class="dropdown" id="umenu" hidden>
        <div class="dd-head"><b>${esc(me.name)}</b><small>${esc(me.email)}</small></div>
        <a href="dashboard.html">📋 Painel</a><a href="chat.html">💬 Mensagens ${badge()}</a><a href="favorites.html">♥ Favoritos</a><a href="profile.html">👤 Perfil</a>
        ${me.isAdmin ? '<a href="admin.html">🛡️ Administração</a>' : ''}
        <button id="logout-btn">↩ Terminar sessão</button></div></div>`
    : `<a class="btn ghost sm" href="login.html">Entrar</a><a class="btn outline sm hide-m" href="register.html">Criar conta</a>`;
  $('#header').innerHTML = `${banner}
  <header class="site-header"><div class="container hdr">
    <a class="brand" href="index.html" aria-label="Pemba Bazaar — início"><img src="logo.svg" alt="" width="36" height="36"><span>Pemba <b>Bazaar</b></span></a>
    <form class="hsearch" action="index.html" method="get" role="search"><input name="q" type="search" value="${esc(q)}" placeholder="Pesquisar produtos…" aria-label="Pesquisar produtos" maxlength="80"><button aria-label="Pesquisar">🔍</button></form>
    <nav class="nav" aria-label="Principal">
      <a href="index.html" class="hide-m ${pg === 'home' ? 'on' : ''}">Início</a>
      <a href="index.html#vendedores" class="hide-m">Vendedores</a>
      ${me ? `<a href="favorites.html" class="hide-m ${pg === 'favorites' ? 'on' : ''}">Favoritos</a><a href="chat.html" class="hide-m ${pg === 'chat' ? 'on' : ''}">Mensagens ${badge()}</a>` : ''}
      <a class="btn primary sm hide-m" href="dashboard.html#publicar">＋ Publicar produto</a>
      ${userArea}
    </nav></div></header>`;
  $('#footer').innerHTML = `<footer class="site-footer"><div class="container">${paymentNotice()}
    <div class="foot-grid"><div><a class="brand" href="index.html"><img src="logo.svg" alt="" width="30" height="30"><span>Pemba <b>Bazaar</b></span></a><p class="muted">A praça online para comprar e vender perto de si. Converse diretamente com o vendedor e combine tudo em segurança.</p></div>
    <div><h4>Explorar</h4><a href="index.html">Início</a><a href="index.html#vendedores">Vendedores</a><a href="dashboard.html#publicar">Publicar produto</a></div>
    <div><h4>Conta</h4>${me ? '<a href="dashboard.html">Painel</a><a href="profile.html">Perfil</a><a href="favorites.html">Favoritos</a>' : '<a href="login.html">Entrar</a><a href="register.html">Criar conta</a>'}</div>
    <div><h4>Segurança</h4><p class="muted small">Nunca partilhe palavras-passe ou códigos. Combine o pagamento só depois de ver o produto. Denuncie anúncios suspeitos.</p></div></div>
    <small class="muted">© ${new Date().getFullYear()} Pemba Bazaar</small></div></footer>`;
  const on = k => pg === k ? 'on' : '';
  $('#bottomnav').innerHTML = `<nav class="bottomnav" aria-label="Navegação móvel">
    <a href="index.html" class="${on('home')}"><i>🏠</i><span>Início</span></a>
    <a href="favorites.html" class="${on('favorites')}"><i>♥</i><span>Favoritos</span></a>
    <a href="dashboard.html#publicar" class="plus" aria-label="Publicar produto"><i>＋</i></a>
    <a href="chat.html" class="${on('chat')}"><i>💬</i><span>Mensagens</span>${badge()}</a>
    <a href="${me ? 'dashboard.html' : 'login.html'}" class="${on('dashboard')}"><i>👤</i><span>${me ? 'Conta' : 'Entrar'}</span></a></nav>`;
  document.body.classList.add('has-bottomnav');

  const um = $('#umbtn');
  if (um) {
    um.onclick = e => { e.stopPropagation(); const m = $('#umenu'); m.hidden = !m.hidden; };
    $('#logout-btn').onclick = async () => { await B.logout(); location.href = 'index.html'; };
  }
  $('#leave-demo')?.addEventListener('click', e => { e.preventDefault(); localStorage.removeItem('pb_mode'); location.href = 'index.html'; });
  $('#reset-demo')?.addEventListener('click', e => { e.preventDefault(); B.resetDemo?.(); location.href = 'index.html'; });
}
document.addEventListener('click', e => { const m = $('#umenu'); if (m && !m.hidden && !e.target.closest('.usermenu')) m.hidden = true; });

let unsubUnread = null, watchedUid = null;
function watchUnread() {
  const uid = state.me?.uid || null;
  if (uid === watchedUid) return;
  unsubUnread?.(); unsubUnread = null; watchedUid = uid; state.unread = 0;
  if (!uid) return;
  unsubUnread = B.listenChats(uid, chats => {
    state.unread = chats.reduce((n, c) => n + (c.unread?.[uid] || 0), 0);
    $$('[data-unread]').forEach(el => { el.textContent = state.unread > 99 ? '99+' : state.unread; el.hidden = !state.unread; });
    document.title = document.title.replace(/^\(\d+\)\s*/, '');
    if (state.unread) document.title = `(${state.unread}) ${document.title}`;
  });
}

// Favoritos (delegação global)
document.addEventListener('click', async e => {
  const b = e.target.closest('[data-fav]'); if (!b) return;
  e.preventDefault(); e.stopPropagation();
  if (!state.me) return goLogin();
  const id = b.dataset.fav;
  try {
    const on = await B.toggleFavorite(state.me.uid, id);
    on ? state.favs.add(id) : state.favs.delete(id);
    $$(`[data-fav]`).filter(x => x.dataset.fav === id).forEach(x => { x.classList.toggle('on', on); if (x.dataset.label) x.textContent = on ? '♥ Guardado' : '♡ Guardar'; });
    toast(on ? 'Guardado nos favoritos' : 'Removido dos favoritos');
    document.dispatchEvent(new CustomEvent('favchange', { detail: { id, on } }));
  } catch (err) { toast(err.message, 'err'); }
});

// Erros não tratados
window.addEventListener('unhandledrejection', e => { console.error(e.reason); if (e.reason?.message) toast(e.reason.message, 'err'); });

// Atualiza o utilizador em memória (ex.: depois de editar o perfil)
export function refreshMe(patch) { Object.assign(state.me, patch); renderChrome(); }

let booted = false;
export async function init({ auth = false, admin = false } = {}) {
  state.cats = await B.getCategories().catch(() => DEFAULT_CATEGORIES);
  await new Promise(resolve => {
    let first = true;
    B.onAuth(u => {
      const prev = state.me; state.me = u;
      if (first) { first = false; resolve(); return; }
      if (prev && !u) { location.href = 'login.html'; return; }
      if (booted) { renderChrome(); watchUnread(); }
    });
  });
  if (auth && !state.me) { goLogin(); return false; }
  if (state.me) state.favs = new Set(await B.listFavorites(state.me.uid).catch(() => []));
  renderChrome(); watchUnread(); booted = true;
  if (admin && !state.me?.isAdmin) {
    $('#main').innerHTML = emptyState('🔒', 'Acesso restrito', 'Esta área é apenas para administradores autorizados.', '<a class="btn primary" href="index.html">Voltar ao início</a>');
    return false;
  }
  return true;
}
