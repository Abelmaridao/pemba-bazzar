// Bate-papo entre compradores e vendedores (conversas privadas, atualização em tempo real).
import {
  init, state, B, $, $$, esc, fmtKz, params, avatar, timeAgo, fmtClock, fmtDay, fmtStamp, emptyState, toast, clean, openReport,
  PAYMENT_NOTICE, safeUrl
} from './app.js';

if (await init({ auth: true })) start();

async function start() {
  const me = state.me;
  const P = params();
  let chats = [], extra = {}, activeId = null, unsubMsgs = null, msgs = [], first = true, marking = false, autoOpened = false;
  let pendingOpen = P.get('chat') || null;
  const sent = []; let sending = false;

  $('#main').innerHTML = `<div class="card chat-app" id="chat-app">
    <aside class="chat-list"><h2>💬 Mensagens</h2><div id="clist"></div></aside>
    <section class="chat-room" id="room"><div class="chat-empty"><div><div style="font-size:3rem">💬</div><h3>Selecione uma conversa</h3><p>As suas conversas com compradores e vendedores aparecem aqui.</p></div></div></section></div>`;

  // Abrir conversa a partir de um anúncio
  const pid = P.get('product');
  if (pid) {
    try {
      const p = await B.getProduct(pid);
      if (!p) toast('Anúncio não encontrado.', 'err');
      else if (p.sellerId === me.uid) toast('Este anúncio é seu — não pode conversar consigo próprio.', 'err');
      else { const c = await B.openChat({ product: p, buyer: me }); extra[c.id] = c; pendingOpen = c.id; }
    } catch (e) { toast(e.message, 'err'); }
  }

  const getChat = id => chats.find(c => c.id === id) || extra[id];
  const otherOf = c => (me.uid === c.buyerId ? { id: c.sellerId, name: c.sellerName, photo: c.sellerPhoto } : { id: c.buyerId, name: c.buyerName, photo: c.buyerPhoto });
  const visible = () => {
    const l = chats.filter(c => c.lastMessage || c.buyerId === me.uid);
    Object.values(extra).forEach(c => { if (!l.find(x => x.id === c.id)) l.unshift(c); });
    return l.sort((a, b) => b.lastAt - a.lastAt);
  };

  function renderList() {
    const list = visible(); const box = $('#clist');
    if (!list.length) { box.innerHTML = `<div style="padding:16px" class="muted">Ainda não tem conversas. Abra um anúncio e clique em <b>“Conversar com vendedor”</b>.</div>`; return; }
    box.innerHTML = list.map(c => {
      const o = otherOf(c); const un = c.unread?.[me.uid] || 0;
      return `<button class="ci ${c.id === activeId ? 'on' : ''} ${un ? 'unread' : ''}" data-id="${esc(c.id)}">${avatar(o.photo, o.name, 44)}
        <div><span class="n">${esc(o.name)}</span><span class="p">${esc(c.productTitle)}</span><span class="lm">${c.lastMessage ? (c.lastSenderId === me.uid ? 'Você: ' : '') + esc(c.lastMessage) : '<i>Nova conversa</i>'}</span></div>
        <div class="when"><span>${c.lastMessage ? fmtStamp(c.lastAt) : ''}</span>${un ? `<b class="badge" style="margin:0">${un}</b>` : ''}</div></button>`;
    }).join('');
    $$('.ci', box).forEach(b => b.onclick = () => openRoom(b.dataset.id));
  }

  function maybeMarkRead() {
    const c = getChat(activeId);
    if (!c || marking || document.hidden || !(c.unread?.[me.uid] > 0)) return;
    marking = true;
    B.markRead(activeId, me.uid).catch(() => {}).finally(() => { marking = false; });
  }

  function openRoom(id) {
    const c = getChat(id); if (!c) return;
    activeId = id; first = true; msgs = [];
    unsubMsgs?.(); $('#chat-app').classList.add('has-room');
    history.replaceState(null, '', 'chat.html?chat=' + encodeURIComponent(id));
    const o = otherOf(c); const img = safeUrl(c.productImage);
    $('#room').innerHTML = `
      <div class="room-head"><button class="btn ghost sm back-m" id="back-m" aria-label="Voltar">←</button>${avatar(o.photo, o.name, 42)}
        <div class="who"><b>${esc(o.name)}</b><span class="muted small">${me.uid === c.buyerId ? 'Vendedor' : 'Comprador'}</span></div>
        <button class="btn ghost sm" id="rep-u" title="Denunciar utilizador">🚩</button></div>
      <a class="prod-mini" href="product.html?id=${encodeURIComponent(c.productId)}">${img ? `<img src="${esc(img)}" alt="">` : '<div class="ph">📦</div>'}<div><b>${esc(c.productTitle)}</b><span>${fmtKz(c.productPrice)}</span></div><span class="small muted">Ver anúncio ›</span></a>
      <div class="msgs" id="msgs" aria-live="polite"></div>
      <form class="composer" id="composer"><textarea id="msg-in" rows="1" maxlength="1000" placeholder="Escreva uma mensagem…" aria-label="Mensagem"></textarea><button class="send" id="send-btn" aria-label="Enviar">➤</button></form>`;
    $('#back-m').onclick = () => { activeId = null; unsubMsgs?.(); $('#chat-app').classList.remove('has-room'); history.replaceState(null, '', 'chat.html'); renderList(); };
    $('#rep-u').onclick = () => openReport({ targetType: 'user', targetId: o.id, targetTitle: o.name, targetOwnerId: o.id });
    const ta = $('#msg-in');
    ta.oninput = () => { ta.style.height = 'auto'; ta.style.height = Math.min(ta.scrollHeight, 130) + 'px'; };
    ta.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); $('#composer').requestSubmit(); } };
    $('#composer').onsubmit = async e => {
      e.preventDefault();
      const text = clean(ta.value, 1000); if (!text) return;
      const now = Date.now();
      while (sent.length && now - sent[0] > 60000) sent.shift();
      if (sent.length >= 20) return toast('Está a enviar mensagens depressa demais. Aguarde um momento.', 'err');
      if (sending) return;
      sending = true; sent.push(now);
      ta.value = ''; ta.style.height = 'auto';
      try { await B.sendMessage(id, me.uid, o.id, text); first = true; }
      catch (err) { ta.value = text; toast(err.message, 'err'); }
      sending = false; ta.focus();
    };
    unsubMsgs = B.listenMessages(id, list => { msgs = list; renderMsgs(); maybeMarkRead(); });
    renderList(); maybeMarkRead();
    if (window.innerWidth > 768) ta.focus();
  }

  function renderMsgs() {
    const box = $('#msgs'); if (!box) return;
    const near = box.scrollHeight - box.scrollTop - box.clientHeight < 140;
    let html = `<div class="sys">ℹ️ ${esc(PAYMENT_NOTICE)}<br>Nunca partilhe palavras-passe ou códigos. Combine o pagamento só depois de ver o produto.</div>`, lastDay = '';
    for (const m of msgs) {
      const day = new Date(m.createdAt).toDateString();
      if (day !== lastDay) { html += `<div class="day">${fmtDay(m.createdAt)}</div>`; lastDay = day; }
      html += `<div class="bub ${m.senderId === me.uid ? 'me' : ''}">${esc(m.text)}<time>${fmtClock(m.createdAt)}</time></div>`;
    }
    if (!msgs.length) html += `<div class="chat-empty" style="height:auto;padding:24px">Diga olá 👋 Pergunte pelo estado do produto e negoceie o preço.</div>`;
    box.innerHTML = html;
    if (first || near) { box.scrollTop = box.scrollHeight; first = false; }
  }

  const unsubList = B.listenChats(me.uid, list => {
    chats = list;
    Object.keys(extra).forEach(id => { if (list.find(c => c.id === id)) delete extra[id]; });
    renderList();
    if (pendingOpen && getChat(pendingOpen)) { const id = pendingOpen; pendingOpen = null; openRoom(id); }
    else if (!activeId && !autoOpened && window.innerWidth > 768 && visible().length && !P.get('chat') && !pid) { autoOpened = true; openRoom(visible()[0].id); }
    else maybeMarkRead();
  });
  document.addEventListener('visibilitychange', maybeMarkRead);
  window.addEventListener('pagehide', () => { unsubList?.(); unsubMsgs?.(); });
  if (pendingOpen && getChat(pendingOpen)) { const id = pendingOpen; pendingOpen = null; openRoom(id); }
}
