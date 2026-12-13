// Editar perfil: foto, dados pessoais e tipo de conta.
import { init, state, B, $, esc, toast, avatar, clean, isPhone, compressImage, refreshMe, PROVINCES, confirmBox } from './app.js';

if (await init({ auth: true })) {
  const m = state.me;
  const roleLabel = { comprador: 'Comprador', vendedor: 'Vendedor', ambos: 'Comprador e vendedor' };
  $('#main').innerHTML = `<div style="max-width:720px;margin:22px auto"><div class="card panel">
    <div class="profile-head"><div id="avatar-box">${avatar(m.photoURL, m.name, 84)}</div>
      <div><h1 style="margin:0;font-size:1.5rem">Editar perfil</h1><p class="muted" style="margin:0">${esc(m.email)}</p>
      <div class="actions" style="margin-top:8px"><label class="btn sm outline" style="margin:0;cursor:pointer">Alterar foto<input type="file" id="photo-in" accept="image/jpeg,image/png,image/webp" hidden></label><button type="button" class="btn sm ghost" id="photo-rm">Remover foto</button></div></div></div>
    <div id="form-msg"></div>
    <form id="pf" novalidate>
      <label>Nome<input name="name" maxlength="60" value="${esc(m.name)}" required></label>
      <label>Telefone<input name="phone" type="tel" maxlength="20" value="${esc(m.phone)}" required></label>
      <label>Localização<input name="location" list="provinces" maxlength="80" value="${esc(m.location)}" required></label>
      <datalist id="provinces">${PROVINCES.map(p => `<option value="${esc(p)}">`).join('')}</datalist>
      <label>Tipo de conta<select name="role">${Object.entries(roleLabel).map(([k, v]) => `<option value="${k}" ${m.role === k ? 'selected' : ''}>${v}</option>`).join('')}</select></label>
      <div class="row end"><button class="btn primary" id="save">Guardar alterações</button></div>
    </form></div>
    <div class="card panel"><h3>Segurança da conta</h3><p class="muted">Para alterar a palavra-passe enviamos um link seguro para o seu e-mail.</p>
      <div class="row"><button class="btn outline" id="pw-reset">Alterar palavra-passe</button><button class="btn ghost" id="logout">Terminar sessão</button></div></div></div>`;

  let photoURL = m.photoURL || '', photoBlob = null, removePhoto = false;
  const paint = src => { $('#avatar-box').innerHTML = src ? `<img class="avatar" style="width:84px;height:84px" src="${esc(src)}" alt="Foto de perfil">` : avatar('', $('#pf').name.value || m.name, 84); };
  $('#photo-in').onchange = async e => {
    const f = e.target.files[0]; if (!f) return;
    try { photoBlob = await compressImage(f, { max: B.imageOpts.avatarMax, q: B.imageOpts.avatarQ, square: true }); removePhoto = false; paint(URL.createObjectURL(photoBlob)); }
    catch (err) { toast(err.message, 'err'); }
  };
  $('#photo-rm').onclick = () => { photoBlob = null; removePhoto = true; paint(''); };

  $('#pf').onsubmit = async e => {
    e.preventDefault(); const f = e.target; $('#form-msg').innerHTML = '';
    const d = { name: clean(f.elements.name.value, 60), phone: clean(f.elements.phone.value, 20), location: clean(f.elements.location.value, 80), role: f.elements.role.value };
    const errs = [];
    if (d.name.length < 2) errs.push('O nome deve ter pelo menos 2 caracteres.');
    if (!isPhone(d.phone)) errs.push('Introduza um telefone válido.');
    if (d.location.length < 2) errs.push('Indique a sua localização.');
    if (errs.length) { $('#form-msg').innerHTML = `<div class="form-error">${errs.map(esc).join('<br>')}</div>`; return; }
    const btn = $('#save'); btn.disabled = true; btn.textContent = 'A guardar…';
    try {
      if (photoBlob) photoURL = await B.uploadImage(`avatars/${m.uid}/avatar.jpg`, photoBlob);
      else if (removePhoto) photoURL = '';
      await B.updateUser(m.uid, { ...d, photoURL });
      await B.syncSellerInfo(m.uid, { name: d.name, photo: photoURL }).catch(() => {});
      refreshMe({ ...d, photoURL }); photoBlob = null; removePhoto = false;
      $('#form-msg').innerHTML = '<div class="form-ok">Perfil atualizado com sucesso.</div>'; toast('Perfil atualizado.');
    } catch (err) { $('#form-msg').innerHTML = `<div class="form-error">${esc(err.message)}</div>`; }
    btn.disabled = false; btn.textContent = 'Guardar alterações';
  };
  $('#pw-reset').onclick = async () => {
    try { await B.resetPassword(m.email); toast('Enviámos um link para ' + m.email + (B.mode === 'demo' ? ' (simulado no demo)' : '') + '.'); } catch (err) { toast(err.message, 'err'); }
  };
  $('#logout').onclick = async () => { if (await confirmBox('Terminar sessão?', 'Terminar', false)) { await B.logout(); location.href = 'index.html'; } };
}
