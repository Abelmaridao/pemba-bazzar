// Painel do utilizador: os meus anúncios e formulário de publicação/edição.
import {
  init, state, B, $, $$, esc, fmtKz, params, catOf, timeAgo, emptyState, toast, confirmBox, safeUrl, clean, isPhone, PROVINCES,
  compressImage, refreshMe, paymentNotice, fmtDate
} from './app.js';

if (await init({ auth: true })) start();

function start() {
  const me = () => state.me;
  $('#main').innerHTML = `<div class="dash"><aside class="card side" id="side"></aside><section id="content"></section></div>`;

  function renderSide(route) {
    const m = me();
    $('#side').innerHTML = `<div class="me">${'' }<div><b>${esc(m.name)}</b><small>${m.role === 'comprador' ? 'Comprador' : m.role === 'vendedor' ? 'Vendedor' : 'Comprador e vendedor'}</small></div></div>
      <a href="dashboard.html#anuncios" class="${route === 'anuncios' ? 'on' : ''}">📦 Meus anúncios</a>
      <a href="dashboard.html#publicar" class="${route === 'publicar' ? 'on' : ''}">＋ Publicar produto</a>
      <a href="chat.html">💬 Mensagens <b class="badge" data-unread ${state.unread ? '' : 'hidden'}>${state.unread}</b></a>
      <a href="favorites.html">♥ Favoritos</a>
      <a href="profile.html">👤 Editar perfil</a>
      ${m.isAdmin ? '<a href="admin.html">🛡️ Administração</a>' : ''}
      <button id="side-logout">↩ Terminar sessão</button>`;
    $('#side-logout').onclick = async () => { await B.logout(); location.href = 'index.html'; };
  }

  async function route() {
    const r = location.hash === '#publicar' ? 'publicar' : 'anuncios';
    renderSide(r);
    $('#content').innerHTML = '<div class="spinner"></div>';
    if (r === 'publicar') await formView(); else await listView();
  }

  // ---------- Lista ----------
  async function listView() {
    let mine = [];
    try { mine = (await B.listProducts()).filter(p => p.sellerId === me().uid); } catch (e) { toast(e.message, 'err'); }
    const views = mine.reduce((n, p) => n + (p.views || 0), 0);
    const el = $('#content');
    el.innerHTML = `<div class="card panel"><div class="row between" style="margin-bottom:14px"><h2 style="margin:0">Meus anúncios</h2><a class="btn primary" href="dashboard.html#publicar">＋ Publicar produto</a></div>
      <div class="stats"><div class="stat"><b>${mine.length}</b><span>Anúncios ativos</span></div><div class="stat"><b>${views}</b><span>Visualizações</span></div><div class="stat"><b>${state.favs.size}</b><span>Favoritos guardados</span></div></div>
      <div class="list" id="my-list">${mine.length ? mine.map(row).join('') : emptyState('📦', 'Ainda não publicou nenhum produto', 'Publique o seu primeiro anúncio e comece a receber mensagens de compradores.', '<a class="btn primary" href="dashboard.html#publicar">＋ Publicar produto</a>')}</div></div>
      <div class="card panel">${paymentNotice()}</div>`;
    $$('[data-del]', el).forEach(b => b.onclick = async () => {
      if (!await confirmBox(`Eliminar o anúncio “${b.dataset.title}”? Esta ação não pode ser desfeita.`, 'Eliminar')) return;
      try { await B.deleteProduct(b.dataset.del); toast('Anúncio eliminado.'); listView(); } catch (e) { toast(e.message, 'err'); }
    });
  }
  const row = p => { const img = safeUrl(p.images?.[0]); return `<div class="li">${img ? `<img src="${esc(img)}" alt="">` : '<div class="ph">📦</div>'}
    <div style="min-width:0"><a class="t" href="product.html?id=${encodeURIComponent(p.id)}">${esc(p.title)}</a><div class="m"><b>${fmtKz(p.price)}</b> · ${esc(catOf(p.category).name)} · ${p.condition === 'novo' ? 'Novo' : 'Usado'}</div><div class="m">${p.views || 0} visualizações · ${timeAgo(p.createdAt)}${p.featured ? ' · ⭐ Destaque' : ''}</div></div>
    <div class="acts"><a class="btn sm" href="product.html?id=${encodeURIComponent(p.id)}">Ver</a><a class="btn sm outline" href="dashboard.html?edit=${encodeURIComponent(p.id)}#publicar">Editar</a><button class="btn sm danger soft" data-del="${esc(p.id)}" data-title="${esc(p.title)}">Eliminar</button></div></div>`; };

  // ---------- Formulário ----------
  async function formView() {
    const el = $('#content'); const editId = params().get('edit');
    let p = null;
    if (editId) {
      try { p = await B.getProduct(editId); } catch { /* ignora */ }
      if (!p || p.sellerId !== me().uid) { el.innerHTML = `<div class="card panel">${emptyState('🔒', 'Anúncio indisponível', 'Só pode editar os seus próprios anúncios.', '<a class="btn primary" href="dashboard.html#anuncios">Voltar aos meus anúncios</a>')}</div>`; return; }
    }
    if (me().role === 'comprador') {
      el.innerHTML = `<div class="card panel"><h2>Ative o modo vendedor</h2><p class="muted">A sua conta está definida como <b>Comprador</b>. Para publicar produtos, ative também o modo vendedor — continuará a poder comprar e conversar normalmente.</p><button class="btn primary" id="be-seller">Ativar modo vendedor</button></div>`;
      $('#be-seller').onclick = async () => { try { await B.updateUser(me().uid, { role: 'ambos' }); refreshMe({ role: 'ambos' }); toast('Modo vendedor ativado.'); formView(); } catch (e) { toast(e.message, 'err'); } };
      return;
    }
    const opts = B.imageOpts;
    let photos = (p?.images || []).map(u => ({ url: u }));   // {url} existente | {blob, preview} nova
    el.innerHTML = `<div class="card panel"><h2>${p ? 'Editar anúncio' : 'Publicar produto'}</h2><div id="form-msg"></div>
      <form id="pform" novalidate><div class="form-grid">
        <label class="full">Nome do produto<input name="title" maxlength="80" value="${esc(p?.title || '')}" placeholder="Ex.: iPhone 13 128GB" required></label>
        <label>Categoria<select name="category" required><option value="">Escolha…</option>${state.cats.map(c => `<option value="${esc(c.id)}" ${p?.category === c.id ? 'selected' : ''}>${esc(c.icon)} ${esc(c.name)}</option>`).join('')}</select></label>
        <label>Preço (Kz)<input name="price" type="number" inputmode="numeric" min="1" max="999999999999" step="1" value="${p ? esc(p.price) : ''}" placeholder="Ex.: 150000" required></label>
        <div><label style="margin-bottom:6px">Estado do produto</label><div class="seg"><label><input type="radio" name="condition" value="novo" ${p?.condition === 'novo' ? 'checked' : ''}><span>Novo</span></label><label><input type="radio" name="condition" value="usado" ${p?.condition === 'usado' ? 'checked' : ''}><span>Usado</span></label></div><div id="cond-err"></div></div>
        <label>Localização<input name="location" list="provinces" maxlength="80" value="${esc(p?.location || me().location || '')}" placeholder="Província ou cidade" required></label>
        <datalist id="provinces">${PROVINCES.map(x => `<option value="${esc(x)}">`).join('')}</datalist>
        <label class="full">Contacto do vendedor<input name="contact" type="tel" maxlength="20" value="${esc(p?.contact || me().phone || '')}" placeholder="+244 923 000 000" required></label>
        <label class="full">Descrição<textarea name="description" rows="6" maxlength="2000" placeholder="Descreva o estado, características, acessórios incluídos, motivo da venda…" required>${esc(p?.description || '')}</textarea></label>
        <div class="full"><label style="margin-bottom:0">Fotografias (1 a ${opts.maxImages}) — a primeira é a capa</label><div class="photos" id="photos"></div><div id="photos-err"></div></div>
      </div>
      <div class="row end"><a class="btn ghost" href="dashboard.html#anuncios">Cancelar</a><button class="btn primary lg" id="save-btn">${p ? 'Guardar alterações' : 'Publicar anúncio'}</button></div></form></div>
      <div class="card panel">${paymentNotice()}</div>`;

    const form = $('#pform');
    const renderPhotos = () => {
      $('#photos').innerHTML = photos.map((ph, i) => `<div class="photo"><img src="${esc(ph.url || ph.preview)}" alt=""><button type="button" data-rm="${i}" aria-label="Remover foto">✕</button>${i === 0 ? '<span class="first">Capa</span>' : ''}</div>`).join('')
        + (photos.length < opts.maxImages ? `<label class="add-photo"><input type="file" id="photo-in" accept="image/jpeg,image/png,image/webp" multiple><span>＋<br>Adicionar<br>foto</span></label>` : '');
      $$('[data-rm]').forEach(b => b.onclick = () => { const [r] = photos.splice(+b.dataset.rm, 1); if (r.preview) URL.revokeObjectURL(r.preview); renderPhotos(); });
      const inp = $('#photo-in');
      if (inp) inp.onchange = async () => {
        for (const f of [...inp.files]) {
          if (photos.length >= opts.maxImages) { toast(`Máximo de ${opts.maxImages} fotografias.`, 'err'); break; }
          try { const blob = await compressImage(f, { max: opts.max, q: opts.q }); photos.push({ blob, preview: URL.createObjectURL(blob) }); }
          catch (e) { toast(e.message, 'err'); }
        }
        renderPhotos();
      };
    };
    renderPhotos();

    const setErr = (name, msg) => {
      const inp = form.elements[name]; const lab = inp.closest('label'); lab.querySelector('.field-err')?.remove(); inp.classList.toggle('bad', !!msg);
      if (msg) { const s = document.createElement('span'); s.className = 'field-err'; s.textContent = msg; lab.append(s); } return !msg;
    };
    form.onsubmit = async e => {
      e.preventDefault(); $('#form-msg').innerHTML = ''; $('#cond-err').innerHTML = ''; $('#photos-err').innerHTML = '';
      const d = {
        title: clean(form.title.value, 80), category: form.category.value, price: Math.round(Number(form.price.value)), condition: form.condition.value,
        location: clean(form.location.value, 80), contact: clean(form.contact.value, 20), description: clean(form.description.value, 2000)
      };
      let ok = true; const c = (n, m) => { ok = setErr(n, m) && ok; };
      c('title', d.title.length >= 3 ? '' : 'O nome deve ter pelo menos 3 caracteres.');
      c('category', d.category ? '' : 'Escolha uma categoria.');
      c('price', Number.isFinite(d.price) && d.price > 0 && d.price < 1e12 ? '' : 'Indique um preço válido em Kz.');
      c('location', d.location.length >= 2 ? '' : 'Indique a localização.');
      c('contact', isPhone(d.contact) ? '' : 'Indique um contacto telefónico válido.');
      c('description', d.description.length >= 10 ? '' : 'A descrição deve ter pelo menos 10 caracteres.');
      if (!d.condition) { ok = false; $('#cond-err').innerHTML = '<span class="field-err">Indique se o produto é novo ou usado.</span>'; }
      if (!photos.length) { ok = false; $('#photos-err').innerHTML = '<span class="field-err">Adicione pelo menos uma fotografia.</span>'; }
      if (!ok) { form.querySelector('.bad, .field-err')?.scrollIntoView({ block: 'center', behavior: 'smooth' }); return; }

      const btn = $('#save-btn'); btn.disabled = true; btn.textContent = 'A guardar…';
      try {
        const images = [];
        for (let i = 0; i < photos.length; i++) {
          const ph = photos[i];
          images.push(ph.url || await B.uploadImage(`products/${me().uid}/${Date.now()}_${i}.jpg`, ph.blob));
        }
        const data = { ...d, images, sellerName: me().name, sellerPhoto: me().photoURL || '' };
        let id = editId;
        if (p) await B.updateProduct(p.id, data); else id = await B.createProduct(data);
        toast(p ? 'Anúncio atualizado.' : 'Anúncio publicado com sucesso!');
        location.href = `product.html?id=${encodeURIComponent(id)}`;
      } catch (err) {
        $('#form-msg').innerHTML = `<div class="form-error">${esc(err.message)}</div>`; btn.disabled = false; btn.textContent = p ? 'Guardar alterações' : 'Publicar anúncio';
      }
    };
  }

  window.addEventListener('hashchange', route);
  route();
}
