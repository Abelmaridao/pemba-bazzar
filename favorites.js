// Lista de produtos favoritos.
import { init, state, B, $, esc, productCard, emptyState, toast } from './app.js';

if (await init({ auth: true })) {
  const main = $('#main');
  main.innerHTML = `<section class="section"><div class="sec-head"><h1 style="margin:0;font-size:1.6rem">♥ Os meus favoritos</h1><span class="muted small" id="fav-count"></span></div><div id="fav-box"><div class="spinner"></div></div></section>`;
  const box = $('#fav-box');
  const render = items => {
    $('#fav-count').textContent = items.length ? `${items.length} ${items.length === 1 ? 'produto' : 'produtos'}` : '';
    box.innerHTML = items.length ? `<div class="grid">${items.map(productCard).join('')}</div>`
      : emptyState('♡', 'Ainda não tem favoritos', 'Toque no coração de um produto para o guardar aqui e consultá-lo mais tarde.', '<a class="btn primary" href="index.html">Explorar produtos</a>');
  };
  try {
    const ids = await B.listFavorites(state.me.uid);
    const found = (await Promise.all(ids.map(id => B.getProduct(id).catch(() => null)))).filter(Boolean);
    // remove silenciosamente favoritos de anúncios que já não existem
    ids.filter(id => !found.find(p => p.id === id)).forEach(id => B.toggleFavorite(state.me.uid, id).then(() => state.favs.delete(id)).catch(() => {}));
    let items = found;
    items.forEach(p => state.favs.add(p.id));
    render(items);
    document.addEventListener('favchange', e => { if (!e.detail.on) { items = items.filter(p => p.id !== e.detail.id); render(items); } });
  } catch (e) { box.innerHTML = `<div class="form-error">${esc(e.message)}</div>`; }
}
