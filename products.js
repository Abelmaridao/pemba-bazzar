// Página inicial (com pesquisa e filtros) e página individual do produto.
import {
  init, state, B, $, $$, esc, fmtKz, params, catOf, timeAgo, avatar, productCard, emptyState, skeletonGrid, toast, confirmBox,
  openReport, goLogin, waLink, norm, safeUrl, paymentNotice, PROVINCES, fmtDate
} from './app.js';

await init();
const pg = document.body.dataset.page;
if (pg === 'home') home();
if (pg === 'product') productPage();

// ====================== INÍCIO / PESQUISA ======================
async function home() {
  const P = params();
  const f0 = { q: P.get('q') || '', cat: P.get('cat') || '', min: P.get('min') || '', max: P.get('max') || '', loc: P.get('loc') || '', cond: P.get('cond') || '', sort: P.get('sort') || 'recent', seller: P.get('seller') || '' };
  const searching = ['q', 'cat', 'min', 'max', 'loc', 'cond', 'seller'].some(k => f0[k] !== '');

  $('#main').innerHTML = `
  <section class="hero" id="hero" ${searching ? 'hidden' : ''}>
    <h1>Compre e venda perto de si, com conversa direta</h1>
    <p>Encontre telemóveis, carros, imóveis e muito mais. Fale com o vendedor, negoceie o preço e combine o pagamento diretamente com ele.</p>
    <form class="hero-search" action="index.html" method="get" role="search"><input name="q" type="search" placeholder="O que procura hoje?" aria-label="Pesquisar" maxlength="80"><button class="btn accent">Pesquisar</button></form>
    <div class="hero-actions"><a class="btn accent" href="dashboard.html#publicar">＋ Publicar produto</a><a class="btn" style="background:rgba(255,255,255,.18);color:#fff" href="#categorias">Ver categorias</a></div>
  </section>
  <section class="section" id="categorias"><div class="sec-head"><h2>Categorias</h2></div>
    <div class="cats">${state.cats.map(c => `<a class="cat" href="index.html?cat=${encodeURIComponent(c.id)}" data-cat="${esc(c.id)}"><i>${esc(c.icon)}</i>${esc(c.name)}</a>`).join('')}</div></section>

  <div id="results-view" ${searching ? '' : 'hidden'}>
    <div class="search-layout">
      <aside class="card filters" id="filters"><h3>Filtrar</h3>
        <label>Nome do produto<input id="f-q" type="search" maxlength="80" placeholder="Ex.: iPhone" value="${esc(f0.q)}"></label>
        <label>Categoria<select id="f-cat"><option value="">Todas</option>${state.cats.map(c => `<option value="${esc(c.id)}" ${c.id === f0.cat ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select></label>
        <div class="two"><label>Preço mín. (Kz)<input id="f-min" type="number" min="0" inputmode="numeric" value="${esc(f0.min)}"></label><label>Preço máx. (Kz)<input id="f-max" type="number" min="0" inputmode="numeric" value="${esc(f0.max)}"></label></div>
        <label>Localização<input id="f-loc" list="provinces" maxlength="60" placeholder="Província ou cidade" value="${esc(f0.loc)}"></label>
        <datalist id="provinces">${PROVINCES.map(p => `<option value="${esc(p)}">`).join('')}</datalist>
        <label>Estado<select id="f-cond"><option value="">Novos e usados</option><option value="novo" ${f0.cond === 'novo' ? 'selected' : ''}>Novo</option><option value="usado" ${f0.cond === 'usado' ? 'selected' : ''}>Usado</option></select></label>
        <a class="btn ghost block" href="index.html">Limpar filtros</a></aside>
      <div><div class="res-head"><div><h2 id="res-title" style="margin:0">Resultados</h2><span class="muted small" id="res-count"></span></div>
        <div class="row"><button class="btn outline sm only-m" id="toggle-filters">⚙ Filtros</button>
        <select id="f-sort" style="margin:0;width:auto" aria-label="Ordenar"><option value="recent">Mais recentes</option><option value="price_asc">Preço: do mais baixo</option><option value="price_desc">Preço: do mais alto</option><option value="popular">Mais populares</option></select></div></div>
        <div id="res-grid">${skeletonGrid(6)}</div><div class="row" style="justify-content:center;margin:20px 0"><button class="btn outline" id="more" hidden>Carregar mais</button></div></div>
    </div></div>

  <div id="home-view" ${searching ? 'hidden' : ''}>${skeletonGrid(8)}</div>`;

  $('#f-sort').value = f0.sort;
  let all = [];
  try { all = await B.listProducts(); } catch (e) { $('#home-view').innerHTML = `<div class="form-error">${esc(e.message)}</div>`; $('#res-grid').innerHTML = ''; return; }

  if (searching) setupResults(all); else renderHome(all);
}

function renderHome(all) {
  const root = $('#home-view');
  if (!all.length) {
    root.innerHTML = emptyState('🛍️', 'Ainda não há produtos publicados', 'Seja o primeiro a publicar um produto no Pemba Bazaar!', '<a class="btn primary" href="dashboard.html#publicar">＋ Publicar produto</a>');
    return;
  }
  const grid = list => `<div class="grid">${list.map(productCard).join('')}</div>`;
  const featured = all.filter(p => p.featured).slice(0, 8);
  const recent = all.slice(0, 8);
  const popular = [...all].sort((a, b) => (b.views || 0) - (a.views || 0)).slice(0, 8);
  const sellerMap = new Map();
  all.forEach(p => { const s = sellerMap.get(p.sellerId) || { id: p.sellerId, name: p.sellerName, photo: p.sellerPhoto, loc: p.location, n: 0 }; s.n++; sellerMap.set(p.sellerId, s); });
  const sellers = [...sellerMap.values()].sort((a, b) => b.n - a.n).slice(0, 8);
  root.innerHTML = `
    ${featured.length ? `<section class="section" id="destaques"><div class="sec-head"><h2>⭐ Em destaque</h2></div>${grid(featured)}</section>` : ''}
    <section class="section" id="recentes"><div class="sec-head"><h2>🆕 Publicados recentemente</h2></div>${grid(recent)}</section>
    <section class="section" id="populares"><div class="sec-head"><h2>🔥 Mais populares</h2></div>${grid(popular)}</section>
    <section class="section" id="vendedores"><div class="sec-head"><h2>🏪 Vendedores</h2><span class="muted small">Quem mais publica no Pemba Bazaar</span></div>
      <div class="sellers">${sellers.map(s => `<a class="card seller" href="index.html?seller=${encodeURIComponent(s.id)}">${avatar(s.photo, s.name, 48)}<div><b>${esc(s.name)}</b><small>${s.n} ${s.n === 1 ? 'anúncio' : 'anúncios'} · ${esc(s.loc)}</small></div></a>`).join('')}</div></section>
    <section class="section"><div class="card" style="padding:22px;display:flex;gap:16px;align-items:center;flex-wrap:wrap;justify-content:space-between"><div><h2 style="margin:0 0 4px">Tem algo para vender?</h2><p class="muted" style="margin:0">Publique o seu anúncio em poucos minutos e converse com os compradores.</p></div><a class="btn primary lg" href="dashboard.html#publicar">＋ Publicar produto</a></div></section>
    ${''}`;
  if (location.hash === '#vendedores') $('#vendedores')?.scrollIntoView();
}

function setupResults(all) {
  const PAGE = 24; let shown = PAGE; let timer;
  const ids = { q: '#f-q', cat: '#f-cat', min: '#f-min', max: '#f-max', loc: '#f-loc', cond: '#f-cond', sort: '#f-sort' };
  const read = () => Object.fromEntries(Object.entries(ids).map(([k, s]) => [k, $(s).value.trim()]));
  const seller = params().get('seller') || '';

  const match = (p, f) => {
    if (seller && p.sellerId !== seller) return false;
    if (f.cat && p.category !== f.cat) return false;
    if (f.cond && p.condition !== f.cond) return false;
    if (f.min !== '' && p.price < Number(f.min)) return false;
    if (f.max !== '' && p.price > Number(f.max)) return false;
    if (f.loc && !norm(p.location).includes(norm(f.loc))) return false;
    if (f.q) {
      const hay = norm(`${p.title} ${p.description} ${catOf(p.category).name} ${p.location}`);
      if (!norm(f.q).split(/\s+/).filter(Boolean).every(w => hay.includes(w))) return false;
    }
    return true;
  };
  const sorters = { recent: (a, b) => b.createdAt - a.createdAt, price_asc: (a, b) => a.price - b.price, price_desc: (a, b) => b.price - a.price, popular: (a, b) => (b.views || 0) - (a.views || 0) };

  function apply(reset = true) {
    if (reset) shown = PAGE;
    const f = read();
    const sp = new URLSearchParams(); Object.entries(f).forEach(([k, v]) => { if (v && !(k === 'sort' && v === 'recent')) sp.set(k, v); }); if (seller) sp.set('seller', seller);
    history.replaceState(null, '', sp.toString() ? `?${sp}` : location.pathname);
    const list = all.filter(p => match(p, f)).sort(sorters[f.sort] || sorters.recent);
    const sellerName = seller ? (all.find(p => p.sellerId === seller)?.sellerName || 'vendedor') : '';
    $('#res-title').textContent = seller ? `Anúncios de ${sellerName}` : f.q ? `Resultados para “${f.q}”` : f.cat ? catOf(f.cat).name : 'Resultados';
    $('#res-count').textContent = `${list.length} ${list.length === 1 ? 'produto encontrado' : 'produtos encontrados'}`;
    $('#res-grid').innerHTML = list.length ? `<div class="grid">${list.slice(0, shown).map(productCard).join('')}</div>`
      : emptyState('🔎', 'Nenhum produto encontrado', 'Tente outras palavras ou remova alguns filtros.', '<a class="btn outline" href="index.html">Limpar pesquisa</a>');
    $('#more').hidden = list.length <= shown;
  }
  Object.values(ids).forEach(s => $(s).addEventListener(s === '#f-q' || s === '#f-min' || s === '#f-max' || s === '#f-loc' ? 'input' : 'change', () => { clearTimeout(timer); timer = setTimeout(apply, 220); }));
  $('#more').onclick = () => { shown += PAGE; apply(false); };
  $('#toggle-filters').onclick = () => $('#filters').classList.toggle('open');
  apply();
}

// ====================== PÁGINA DO PRODUTO ======================
async function productPage() {
  const main = $('#main'); const id = params().get('id');
  main.innerHTML = '<div class="spinner"></div>';
  let p = null;
  try { p = id ? await B.getProduct(id) : null; } catch (e) { toast(e.message, 'err'); }
  if (!p) { main.innerHTML = emptyState('🔎', 'Anúncio não encontrado', 'Este anúncio pode ter sido removido pelo vendedor.', '<a class="btn primary" href="index.html">Ver outros produtos</a>'); return; }

  document.title = `${p.title} — Pemba Bazaar`;
  const mine = state.me?.uid === p.sellerId;
  const key = 'pb_seen_' + id;
  try { if (!mine && !sessionStorage.getItem(key)) { sessionStorage.setItem(key, '1'); B.addView(id); p.views = (p.views || 0) + 1; } } catch { /* ignora */ }

  const imgs = (p.images || []).map(safeUrl).filter(Boolean);
  const cat = catOf(p.category);
  const fav = state.favs.has(p.id);
  const phoneHref = 'tel:' + String(p.contact).replace(/[^\d+]/g, '');

  main.innerHTML = `
  <nav class="crumbs"><a href="index.html">Início</a> › <a href="index.html?cat=${encodeURIComponent(p.category)}">${esc(cat.name)}</a> › ${esc(p.title)}</nav>
  <div class="pd">
    <div class="gallery"><div class="main">${imgs.length ? `<img id="main-img" src="${esc(imgs[0])}" alt="${esc(p.title)}">` : '<div class="noimg">📦</div>'}</div>
      ${imgs.length > 1 ? `<div class="thumbs">${imgs.map((u, i) => `<button class="${i ? '' : 'on'}" data-i="${i}" aria-label="Foto ${i + 1}"><img src="${esc(u)}" alt=""></button>`).join('')}</div>` : ''}</div>
    <div class="card pd-info">
      <h1>${esc(p.title)}</h1>
      <div class="price">${fmtKz(p.price)}</div>
      <div class="chips"><span class="chip ${p.condition === 'novo' ? 'novo' : 'usado'}">${p.condition === 'novo' ? 'Novo' : 'Usado'}</span><span class="chip">${esc(cat.icon)} ${esc(cat.name)}</span><span class="chip">📍 ${esc(p.location)}</span>${p.featured ? '<span class="chip" style="background:#fef3c7">⭐ Destaque</span>' : ''}</div>
      <p class="muted small">Publicado ${timeAgo(p.createdAt)} · ${p.views || 0} ${(p.views || 0) === 1 ? 'visualização' : 'visualizações'}</p>
      <div class="seller-box">${avatar(p.sellerPhoto, p.sellerName, 46)}<div><b>${esc(p.sellerName)}</b><br><a class="small" href="index.html?seller=${encodeURIComponent(p.sellerId)}">Ver todos os anúncios</a></div></div>
      <div class="actions" id="actions"></div>
      ${paymentNotice()}
      ${mine ? '' : `<div class="row" style="justify-content:center"><button class="link-btn" id="rep-prod">🚩 Denunciar anúncio</button><button class="link-btn" id="rep-user">🚩 Denunciar vendedor</button></div>`}
    </div>
  </div>
  <section class="card" style="padding:22px;margin-bottom:24px"><h2>Descrição</h2><div class="desc">${esc(p.description)}</div></section>
  <section id="related"></section>`;

  const actions = $('#actions');
  if (mine) {
    actions.innerHTML = `<a class="btn primary lg" href="dashboard.html?edit=${encodeURIComponent(p.id)}#publicar">✏️ Editar anúncio</a><button class="btn danger soft" id="del-btn">🗑 Eliminar anúncio</button>`;
    $('#del-btn').onclick = async () => {
      if (!await confirmBox('Eliminar este anúncio? Esta ação não pode ser desfeita.', 'Eliminar')) return;
      try { await B.deleteProduct(p.id); toast('Anúncio eliminado.'); location.href = 'dashboard.html'; } catch (e) { toast(e.message, 'err'); }
    };
  } else {
    actions.innerHTML = `<button class="btn primary lg block" id="chat-btn">💬 Conversar com vendedor</button>
      <button class="btn outline block" data-fav="${esc(p.id)}" data-label="1">${fav ? '♥ Guardado' : '♡ Guardar nos favoritos'}</button>
      <div class="row"><span class="muted small" style="flex:1 1 100%">Contacto do vendedor: <b>${esc(p.contact)}</b></span><a class="btn sm" href="${esc(phoneHref)}">📞 Ligar</a><a class="btn sm" href="${esc(waLink(p.contact))}" target="_blank" rel="noopener noreferrer">WhatsApp</a></div>`;
    $('#chat-btn').onclick = () => { if (!state.me) return goLogin(); location.href = 'chat.html?product=' + encodeURIComponent(p.id); };
    $('#rep-prod').onclick = () => openReport({ targetType: 'product', targetId: p.id, targetTitle: p.title, targetOwnerId: p.sellerId });
    $('#rep-user').onclick = () => openReport({ targetType: 'user', targetId: p.sellerId, targetTitle: p.sellerName, targetOwnerId: p.sellerId });
  }
  $$('.thumbs button').forEach(b => b.onclick = () => { $('#main-img').src = imgs[+b.dataset.i]; $$('.thumbs button').forEach(x => x.classList.toggle('on', x === b)); });

  try {
    const all = await B.listProducts();
    const rel = all.filter(x => x.category === p.category && x.id !== p.id).slice(0, 4);
    if (rel.length) $('#related').innerHTML = `<div class="sec-head"><h2>Produtos semelhantes</h2></div><div class="grid">${rel.map(productCard).join('')}</div>`;
  } catch { /* ignora */ }
}
