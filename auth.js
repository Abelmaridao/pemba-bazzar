// Registo, início de sessão e recuperação de palavra-passe.
import { init, state, B, isDemo, $, esc, toast, modal, isEmail, isPhone, clean, safeNext, params, PROVINCES, compressImage, paymentNotice } from './app.js';

await init();
const pg = document.body.dataset.page;
const next = () => safeNext(params().get('next'));
if (state.me) location.replace(next());

function fieldErr(input, msg) {
  const label = input.closest('label') || input.parentElement;
  label.querySelector('.field-err')?.remove();
  input.classList.toggle('bad', !!msg);
  if (msg) { const s = document.createElement('span'); s.className = 'field-err'; s.textContent = msg; label.append(s); }
  return !msg;
}
const clearErrs = form => form.querySelectorAll('.field-err').forEach(e => e.remove()) || form.querySelectorAll('.bad').forEach(e => e.classList.remove('bad'));
const showMsg = (text, ok = false) => { const box = $('#form-msg'); box.innerHTML = text ? `<div class="${ok ? 'form-ok' : 'form-error'}" role="alert">${esc(text)}</div>` : ''; };

if (pg === 'login') {
  const form = $('#login-form');
  let fails = 0, lockUntil = 0;
  form.onsubmit = async e => {
    e.preventDefault(); clearErrs(form); showMsg('');
    const wait = Math.ceil((lockUntil - Date.now()) / 1000);
    if (wait > 0) return showMsg(`Demasiadas tentativas falhadas. Aguarde ${wait}s e tente de novo.`);
    const email = form.email.value.trim(), pw = form.password.value;
    let ok = fieldErr(form.email, isEmail(email) ? '' : 'Introduza um e-mail válido.');
    ok = fieldErr(form.password, pw ? '' : 'Introduza a palavra-passe.') && ok;
    if (!ok) return;
    const btn = $('button.primary', form); btn.disabled = true; btn.textContent = 'A entrar…';
    try { await B.login(email, pw); location.href = next(); }
    catch (err) { if (++fails >= 5) { lockUntil = Date.now() + 30000; fails = 0; } showMsg(err.message); btn.disabled = false; btn.textContent = 'Entrar'; }
  };
  $('#forgot').onclick = e => {
    e.preventDefault();
    const m = modal(`<h3>Recuperar palavra-passe</h3><p class="muted">Indique o e-mail da sua conta. Enviaremos um link para definir uma nova palavra-passe.</p>
      <form id="rec-form" novalidate><label>E-mail<input type="email" name="email" autocomplete="email" value="${esc(form.email.value)}" required></label><div id="rec-msg"></div>
      <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Enviar link</button></div></form>`);
    $('#rec-form', m.el).onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target;
      if (!fieldErr(f.email, isEmail(f.email.value) ? '' : 'Introduza um e-mail válido.')) return;
      const btn = $('button.primary', f); btn.disabled = true;
      try {
        await B.resetPassword(f.email.value);
        $('#rec-msg', m.el).innerHTML = `<div class="form-ok">Se existir uma conta com este e-mail, enviámos um link para redefinir a palavra-passe. Verifique também a pasta de spam.${isDemo ? ' (No demo o envio é simulado.)' : ''}</div>`;
      } catch (err) { $('#rec-msg', m.el).innerHTML = `<div class="form-error">${esc(err.message)}</div>`; btn.disabled = false; }
    };
  };
  const resetTok = params().get('reset');
  if (resetTok && !isDemo) {
    const m = modal(`<h3>Definir nova palavra-passe</h3><form id="nw-form" novalidate><label>Nova palavra-passe<input type="password" name="pw" autocomplete="new-password" required><small class="muted" style="font-weight:400">Mínimo 8 caracteres, com letras e números.</small></label>
      <label>Confirmar<input type="password" name="pw2" autocomplete="new-password" required></label><div id="nw-msg"></div>
      <div class="row end"><button type="button" class="btn ghost" data-close>Cancelar</button><button class="btn primary">Guardar</button></div></form>`);
    $('#nw-form', m.el).onsubmit = async ev => {
      ev.preventDefault(); const f = ev.target; const pw = f.pw.value;
      const okp = pw.length >= 8 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
      if (!fieldErr(f.pw, okp ? '' : 'Mínimo 8 caracteres, com letras e números.') | !fieldErr(f.pw2, f.pw2.value === pw ? '' : 'As palavras-passe não coincidem.')) return;
      const btn = $('button.primary', f); btn.disabled = true;
      try { await B.confirmReset(resetTok, pw); history.replaceState(null, '', 'login.html'); m.close(); showMsg('Palavra-passe atualizada! Já pode entrar.', true); }
      catch (err) { $('#nw-msg', m.el).innerHTML = `<div class="form-error">${esc(err.message)}</div>`; btn.disabled = false; }
    };
  }
  if (isDemo) {
    const box = $('#demo-box'); box.hidden = false;
    box.innerHTML = `<p class="muted small"><b>Contas de teste</b> (clique para entrar):</p><div class="row">
      <button class="btn sm outline" data-acc="ana@demo.ao|demo1234">Comprador</button>
      <button class="btn sm outline" data-acc="maria@demo.ao|demo1234">Vendedor (Maria)</button>
      <button class="btn sm outline" data-acc="joao@demo.ao|demo1234">Vendedor (João)</button>
      <button class="btn sm outline" data-acc="admin@pembabazaar.demo|admin123">Administrador</button></div>`;
    box.onclick = e => { const b = e.target.closest('[data-acc]'); if (!b) return; const [em, pw] = b.dataset.acc.split('|'); form.email.value = em; form.password.value = pw; form.requestSubmit(); };
  }
}

if (pg === 'register') {
  const form = $('#register-form');
  $('#provinces').innerHTML = PROVINCES.map(p => `<option value="${esc(p)}">`).join('');
  let photoBlob = null;
  form.photo.onchange = async () => {
    const f = form.photo.files[0]; photoBlob = null; $('#photo-prev').innerHTML = '';
    if (!f) return;
    try { photoBlob = await compressImage(f, { max: B.imageOpts.avatarMax, q: B.imageOpts.avatarQ, square: true }); $('#photo-prev').innerHTML = `<img class="avatar" style="width:64px;height:64px" src="${URL.createObjectURL(photoBlob)}" alt="Pré-visualização">`; }
    catch (err) { toast(err.message, 'err'); form.photo.value = ''; }
  };
  form.onsubmit = async e => {
    e.preventDefault(); clearErrs(form); showMsg('');
    const v = { name: clean(form.name.value, 60), email: form.email.value.trim().toLowerCase(), phone: clean(form.phone.value, 20), location: clean(form.location.value, 80), password: form.password.value, role: form.role.value };
    let ok = true; const chk = (inp, msg) => { ok = fieldErr(inp, msg) && ok; };
    chk(form.name, v.name.length >= 2 ? '' : 'Indique o seu nome (mín. 2 letras).');
    chk(form.email, isEmail(v.email) ? '' : 'Introduza um e-mail válido.');
    chk(form.phone, isPhone(v.phone) ? '' : 'Introduza um telefone válido (ex.: +244 923 000 000).');
    chk(form.location, v.location.length >= 2 ? '' : 'Indique a sua localização (província ou cidade).');
    chk(form.password, v.password.length >= 8 && /[A-Za-z]/.test(v.password) && /\d/.test(v.password) ? '' : 'A palavra-passe deve ter pelo menos 8 caracteres, com letras e números.');
    chk(form.password2, form.password2.value === v.password ? '' : 'As palavras-passe não coincidem.');
    if (!form.terms.checked) { ok = false; showMsg('Tem de aceitar as regras da plataforma para criar a conta.'); }
    if (!ok) return;
    const btn = $('button.primary', form); btn.disabled = true; btn.textContent = 'A criar conta…';
    try {
      const u = await B.register(v);
      if (photoBlob) {
        try { const url = await B.uploadImage(`avatars/${u.uid}/avatar.jpg`, photoBlob); await B.updateUser(u.uid, { photoURL: url }); }
        catch { toast('Conta criada, mas não foi possível carregar a fotografia. Pode adicioná-la no perfil.', 'err'); }
      }
      location.href = next();
    } catch (err) { showMsg(err.message); btn.disabled = false; btn.textContent = 'Criar conta'; }
  };
}
