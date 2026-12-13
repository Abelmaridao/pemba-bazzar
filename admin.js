// Painel de administração (acesso restrito a administradores autorizados).
import {
  init, state, B, $, $$, esc, fmtKz, fmtDate, timeAgo, avatar, catOf, emptyState, toast, confirmBox, safeUrl, norm, slug, modal
} from './app.js';

if (await init({ auth: true, admin: true })) start();

function start() {
  const TABS = [['stats', '📊 Estatísticas'], ['users', '👥 Utilizadores'], ['products', '📦 Anúncios'], ['reports', '🚩 Denúncias'], ['cats', '🏷️ Categorias']];
  $('#main').innerHTML = `<div style="margin:22px 0"><h1 style="font-size:1.6rem">🛡️ Administração</h1>
    <div class="tabs" id="tabs">${TABS.map(([k, l]) => `<button class="tab" data-t="${k}">${l}</button>`).join('')}</div><div id="tab-body"></div></div>`;
  const views = { stats, users, products, reports, cats };
  async function go(t) {
    if (!views[t]) t = 'stats';
    $$('.tab').forEach(b => b.classList.toggle('on', b.dataset.t === t));
    history.replaceState(null, '', '#' + t);
    $('#tab-body').innerHTML = '<div class="spinner"></div>';
    try { await views[t](); } catch (e) { $('#tab-body').innerHTML = `<div class="form-error">${esc(e.message)}</div>`; }
  }
  $('#tabs').onclick = e => { const b = e.target.closest('.tab'); if (b) go(b.dataset.t); };
  go(location.hash.slice(1) || 'stats');

  // ---------- Estatísticas ----------
  async function stats() {
    const [s, prods] = await Promise.all([B.stats(), B.listProducts()]);
    const byCat = {}; prods.forEach(p => { byCat[p.category] = (byCat[p.category] || 0) + 1; });
    const rows = Object.entries(byCat).sort((a, b) => b[1] - a[1]); const max = Math.max(1, ...rows.map(r => r[1]));
    $('#tab-body').innerHTML = `<div class="card panel"><div class="stats">
      <div class="stat"><b>${s.users}</b><span>Utilizadores</span></div><div class="stat"><b>${s.products}</b><span>Anúncios publicados</span></div>
      <div class="stat"><b>${s.featured}</b><span>Anúncios em destaque</span></div><div class="stat"><b>${s.views}</b><span>Visualizações totais</span></div>
      <div class="stat ${s.pendingReports ? 'warn' : ''}"><b>${s.pendingReports}</b><span>Denúncias pendentes</span></div><div class="stat ${s.blocked ? 'warn' : ''}"><b>${s.blocked}</b><span>Contas bloqueadas</span></div></div>
      <h3>Anúncios por categoria</h3>${rows.length ? rows.map(([c, n]) => `<div class="bar-row"><span>${esc(catOf(c).icon)} ${esc(catOf(c).name)}</span><div class="bar"><i style="width:${(n / max) * 100}%"></i></div><b>${n}</b></div>`).join('') : '<p class="muted">Sem anúncios ainda.</p>'}
      <p class="muted small" style="margin-top:16px">Por privacidade, o painel não permite ler conversas privadas entre utilizadores.</p></div>`;
  }

  // ---------- Utilizadores ----------
  async function users() {
    let list = await B.listUsers();
    $('#tab-body').innerHTML = `<div class="card panel"><div class="toolbar"><input id="uq" type="search" placeholder="Pesquisar nome ou e-mail…"><span class="muted small" id="ucount"></span></div><div class="tbl-wrap"><table><thead><tr><th>Utilizador</th><th>Contacto</th><th>Tipo</th><th>Registo</th><th>Estado</th><th></th></tr></thead><tbody id="ubody"></tbody></table></div></div>`;
    const draw = () => {
      const q = norm($('#uq').value);
      const l = list.filter(u => !q || norm(u.name + ' ' + u.email).includes(q));
      $('#ucount').textContent = `${l.length} utilizadores`;
      $('#ubody').innerHTML = l.map(u => `<tr><td><div class="row" style="flex-wrap:nowrap">${avatar(u.photoURL, u.name, 34)}<div><b>${esc(u.name)}</b>${u.isAdmin ? ' <span class="pill warn">admin</span>' : ''}<br><span class="muted small">${esc(u.email)}</span></div></div></td>
        <td>${esc(u.phone || '—')}<br><span class="muted small">${esc(u.location || '')}</span></td><td>${esc(u.role)}</td><td>${fmtDate(u.createdAt)}</td>
        <td>${u.blocked ? '<span class="pill bad">Bloqueada</span>' : '<span class="pill ok">Ativa</span>'}</td>
        <td><div class="row" style="flex-wrap:nowrap;gap:6px">${u.uid === state.me.uid ? '' : `<button class="btn sm ghost" data-rl="${esc(u.uid)}" data-name="${esc(u.name)}" title="Gerar link para a pessoa definir nova palavra-passe">🔑 Link</button>`}${u.uid === state.me.uid || u.isAdmin ? '' : `<button class="btn sm ${u.blocked ? 'outline' : 'danger soft'}" data-block="${esc(u.uid)}" data-on="${u.blocked ? 0 : 1}" data-name="${esc(u.name)}">${u.blocked ? 'Desbloquear' : 'Bloquear'}</button>`}</div></td></tr>`).join('') || '<tr><td colspan="6" class="muted">Nenhum utilizador.</td></tr>';
      $$('[data-rl]').forEach(b => b.onclick = async () => {
        try {
          const url = await B.adminResetLink(b.dataset.rl);
          const m = modal(`<h3>Link de recuperação</h3><p class="muted">Envie este link a <b>${b.dataset.name}</b> (por exemplo, por WhatsApp). Vale 1 hora e serve para definir uma nova palavra-passe.</p><input id="rl-url" readonly value="${esc(url)}"><div class="row end"><button class="btn ghost" data-close>Fechar</button><button class="btn primary" id="rl-copy">Copiar link</button></div>`);
          $('#rl-copy', m.el).onclick = async () => { try { await navigator.clipboard.writeText(url); toast('Link copiado.'); } catch { $('#rl-url', m.el).select(); toast('Selecione e copie o link.'); } };
        } catch (e) { toast(e.message, 'err'); }
      });
      $$('[data-block]').forEach(b => b.onclick = async () => {
        const on = b.dataset.on === '1';
        if (!await confirmBox(`${on ? 'Bloquear' : 'Desbloquear'} a conta de ${b.dataset.name}?`, on ? 'Bloquear' : 'Desbloquear', on)) return;
        try { await B.setBlocked(b.dataset.block, on); list = await B.listUsers(); draw(); toast(on ? 'Conta bloqueada.' : 'Conta desbloqueada.'); } catch (e) { toast(e.message, 'err'); }
      });
    };
    $('#uq').oninput = draw; draw();
  }

  // ---------- Anúncios ----------
  async function products() {
    let list = await B.listProducts();
    $('#tab-body').innerHTML = `<div class="card panel"><div class="toolbar"><input id="pq" type="search" placeholder="Pesquisar anúncio ou vendedor…"><span class="muted small" id="pcount"></span></div><div class="tbl-wrap"><table><thead><tr><th>Anúncio</th><th>Vendedor</th><th>Preço</th><th>Vis.</th><th>Destaque</th><th></th></tr></thead><tbody id="pbody"></tbody></table></div></div>`;
    const draw = () => {
      const q = norm($('#pq').value);
      const l = list.filter(p => !q || norm(p.title + ' ' + p.sellerName).includes(q));
      $('#pcount').textContent = `${l.length} anúncios`;
      $('#pbody').innerHTML = l.map(p => { const img = safeUrl(p.images?.[0]); return `<tr><td><div class="row" style="flex-wrap:nowrap">${img ? `<img src="${esc(img)}" alt="" style="width:52px;height:40px;object-fit:cover;border-radius:7px">` : ''}<div><a href="product.html?id=${encodeURIComponent(p.id)}"><b>${esc(p.title)}</b></a><br><span class="muted small">${esc(catOf(p.category).name)} · ${timeAgo(p.createdAt)}</span></div></div></td>
        <td>${esc(p.sellerName)}</td><td>${fmtKz(p.price)}</td><td>${p.views || 0}</td>
        <td><button class="btn sm ${p.featured ? 'accent' : 'outline'}" data-feat="${esc(p.id)}" data-on="${p.featured ? 0 : 1}">${p.featured ? '⭐ Destacado' : 'Destacar'}</button></td>
        <td><button class="btn sm danger soft" data-del="${esc(p.id)}" data-title="${esc(p.title)}">Eliminar</button></td></tr>`; }).join('') || '<tr><td colspan="6" class="muted">Nenhum anúncio.</td></tr>';
      $$('[data-feat]').forEach(b => b.onclick = async () => { try { await B.setFeatured(b.dataset.feat, b.dataset.on === '1'); const p = list.find(x => x.id === b.dataset.feat); p.featured = b.dataset.on === '1'; draw(); toast(p.featured ? 'Anúncio destacado.' : 'Destaque removido.'); } catch (e) { toast(e.message, 'err'); } });
      $$('[data-del]').forEach(b => b.onclick = async () => {
        if (!await confirmBox(`Eliminar o anúncio “${b.dataset.title}”? Esta ação não pode ser desfeita.`, 'Eliminar')) return;
        try { await B.deleteProduct(b.dataset.del); list = list.filter(x => x.id !== b.dataset.del); draw(); toast('Anúncio eliminado.'); } catch (e) { toast(e.message, 'err'); }
      });
    };
    $('#pq').oninput = draw; draw();
  }

  // ---------- Denúncias ----------
  async function reports() {
    let list = await B.listReports(); let filter = 'pendente';
    $('#tab-body').innerHTML = `<div class="card panel"><div class="toolbar"><select id="rf"><option value="pendente">Pendentes</option><option value="resolvida">Resolvidas</option><option value="">Todas</option></select><span class="muted small" id="rcount"></span></div><div id="rbody"></div></div>`;
    const draw = () => {
      const l = list.filter(r => !filter || r.status === filter);
      $('#rcount').textContent = `${l.length} denúncias`;
      $('#rbody').innerHTML = l.length ? l.map(r => `<div class="rep"><div class="row between"><div><span class="pill ${r.status === 'pendente' ? 'warn' : 'ok'}">${esc(r.status)}</span> <span class="pill">${r.targetType === 'product' ? 'Anúncio' : 'Utilizador'}</span> <b>${esc(r.targetTitle)}</b></div><span class="muted small">${timeAgo(r.createdAt)}</span></div>
        <div><b>Motivo:</b> ${esc(r.reason)}</div>${r.details ? `<div class="muted">“${esc(r.details)}”</div>` : ''}<div class="muted small">Denunciado por ${esc(r.reporterName || r.reporterId)}</div>
        <div class="row">${r.targetType === 'product' ? `<a class="btn sm" href="product.html?id=${encodeURIComponent(r.targetId)}">Ver anúncio</a><button class="btn sm danger soft" data-rdel="${esc(r.id)}">Eliminar anúncio</button>` : ''}
        ${r.targetOwnerId ? `<button class="btn sm danger soft" data-rblock="${esc(r.id)}">Bloquear utilizador</button>` : ''}
        ${r.status === 'pendente' ? `<button class="btn sm outline" data-rok="${esc(r.id)}">Marcar como resolvida</button>` : `<button class="btn sm ghost" data-rre="${esc(r.id)}">Reabrir</button>`}
        <button class="btn sm ghost" data-rrm="${esc(r.id)}">Apagar denúncia</button></div></div>`).join('') : emptyState('✅', 'Sem denúncias', 'Não há denúncias nesta categoria.');
      const find = id => list.find(r => r.id === id);
      const act = (sel, fn) => $$(sel).forEach(b => b.onclick = async () => { try { await fn(find(Object.values(b.dataset)[0]), b); draw(); } catch (e) { toast(e.message, 'err'); } });
      act('[data-rok]', async r => { await B.setReportStatus(r.id, 'resolvida'); r.status = 'resolvida'; toast('Denúncia resolvida.'); });
      act('[data-rre]', async r => { await B.setReportStatus(r.id, 'pendente'); r.status = 'pendente'; });
      act('[data-rrm]', async r => { if (!await confirmBox('Apagar esta denúncia?', 'Apagar')) return; await B.deleteReport(r.id); list = list.filter(x => x.id !== r.id); });
      act('[data-rdel]', async r => { if (!await confirmBox(`Eliminar o anúncio “${r.targetTitle}”?`, 'Eliminar')) return; await B.deleteProduct(r.targetId); await B.setReportStatus(r.id, 'resolvida'); r.status = 'resolvida'; toast('Anúncio eliminado.'); });
      act('[data-rblock]', async r => { if (!await confirmBox('Bloquear a conta do utilizador denunciado?', 'Bloquear')) return; await B.setBlocked(r.targetOwnerId, true); await B.setReportStatus(r.id, 'resolvida'); r.status = 'resolvida'; toast('Conta bloqueada.'); });
    };
    $('#rf').onchange = e => { filter = e.target.value; draw(); }; draw();
  }

  // ---------- Categorias ----------
  async function cats() {
    let list = (await B.getCategories()).map(c => ({ ...c }));
    const draw = () => {
      $('#tab-body').innerHTML = `<div class="card panel"><h3>Gerir categorias</h3><p class="muted small">Renomear não afeta os anúncios existentes. Ao remover uma categoria, os anúncios mantêm-na, mas ela deixa de aparecer nos filtros.</p>
        <div id="cat-list">${list.map((c, i) => `<div class="cat-edit"><input data-ci="${i}" data-f="icon" value="${esc(c.icon)}" maxlength="4" aria-label="Ícone"><input data-ci="${i}" data-f="name" value="${esc(c.name)}" maxlength="40" aria-label="Nome"><button class="btn sm danger soft" data-crm="${i}">Remover</button></div>`).join('')}</div>
        <div class="cat-edit" style="margin-top:14px"><input id="nc-icon" placeholder="🙂" maxlength="4" aria-label="Ícone da nova categoria"><input id="nc-name" placeholder="Nova categoria" maxlength="40" aria-label="Nome da nova categoria"><button class="btn sm primary" id="nc-add">Adicionar</button></div>
        <div class="row end"><button class="btn primary" id="cat-save">Guardar categorias</button></div></div>`;
      $$('[data-ci]').forEach(i => i.oninput = () => { list[+i.dataset.ci][i.dataset.f] = i.value; });
      $$('[data-crm]').forEach(b => b.onclick = () => { if (list.length <= 1) return toast('Tem de existir pelo menos uma categoria.', 'err'); list.splice(+b.dataset.crm, 1); draw(); });
      $('#nc-add').onclick = () => {
        const name = $('#nc-name').value.trim(), icon = $('#nc-icon').value.trim() || '📦';
        if (name.length < 2) return toast('Indique o nome da categoria.', 'err');
        let id = slug(name); while (list.find(c => c.id === id)) id += '-2';
        list.push({ id, name, icon }); draw();
      };
      $('#cat-save').onclick = async () => {
        if (list.some(c => c.name.trim().length < 2)) return toast('Todas as categorias precisam de nome.', 'err');
        try { await B.saveCategories(list.map(c => ({ id: c.id, name: c.name.trim(), icon: c.icon.trim() || '📦' }))); state.cats = list; toast('Categorias guardadas.'); } catch (e) { toast(e.message, 'err'); }
      };
    };
    draw();
  }
}
