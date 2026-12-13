// Đăng nhập Google (tùy chọn), đếm lượt truy cập và gửi góp ý lên Firebase.
const V = '10.12.2';
const cfg = window.FB_CONFIG;
const $ = s => document.querySelector(s);
const acct = $('#acct'), fbBtn = $('#bFb'), dlg = $('#fbDlg');
let api = null, user = null;

function today() {
  const d = new Date(), p = n => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
function onceThisSession(key) {
  try { if (sessionStorage.getItem(key)) return false; sessionStorage.setItem(key, '1'); } catch (e) {}
  return true;
}
function esc(s) { return String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }

function renderAcct() {
  if (!api) { acct.innerHTML = ''; return; }
  if (user) {
    acct.innerHTML = `<span class="who" title="${esc(user.email)}">👤 ${esc(user.displayName || user.email)}</span> <button id="bOut" title="Đăng xuất">Đăng xuất</button>`;
    $('#bOut').onclick = () => api.signOut(api.auth);
  } else {
    acct.innerHTML = `<button id="bIn" title="Không bắt buộc. Khi đăng nhập, Gmail và tên của bạn được lưu để chủ web biết ai đang dùng tool.">🔑 Đăng nhập Google</button>`;
    $('#bIn').onclick = async () => {
      try { await api.signInWithPopup(api.auth, new api.GoogleAuthProvider()); }
      catch (e) { if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') alert('Không đăng nhập được: ' + (e.code || e.message)); }
    };
  }
}

async function countVisit() {
  if (!onceThisSession('bb_visit_' + today())) return;
  const ref = api.doc(api.db, 'visits', today());
  try { await api.updateDoc(ref, { count: api.increment(1) }); }
  catch (e) { try { await api.setDoc(ref, { count: 1 }); } catch (e2) { await api.updateDoc(ref, { count: api.increment(1) }).catch(() => {}); } }
}

async function countLogin(u) {
  if (!onceThisSession('bb_login_' + u.uid)) return;
  const ref = api.doc(api.db, 'users', u.uid);
  const base = { email: u.email, name: u.displayName || '', photo: u.photoURL || '', lastLogin: api.serverTimestamp(), lastEx: $('#ex')?.value || '' };
  try {
    const snap = await api.getDoc(ref);
    if (snap.exists()) await api.updateDoc(ref, { ...base, logins: api.increment(1) });
    else await api.setDoc(ref, { ...base, logins: 1, firstLogin: api.serverTimestamp() });
  } catch (e) { console.warn('Không ghi được lượt đăng nhập', e); }
}

function openDlg() {
  $('#fbMsg').textContent = '';
  $('#fbWho').innerHTML = user
    ? `Gửi với tài khoản <b>${esc(user.email)}</b>. <label><input type="checkbox" id="fbAnon"> Gửi ẩn danh</label>`
    : 'Bạn chưa đăng nhập: góp ý sẽ gửi ẩn danh (có thể ghi tên bên dưới).';
  $('#fbName').value = user ? (user.displayName || '') : ($('#fbName').value || '');
  dlg.style.display = 'flex';
  $('#fbText').focus();
}

async function send() {
  const text = $('#fbText').value.trim(), msg = $('#fbMsg');
  if (!text) { msg.textContent = 'Bạn chưa nhập nội dung góp ý.'; return; }
  if (!api) { msg.textContent = 'Chủ web chưa bật chức năng góp ý.'; return; }
  const anon = !user || $('#fbAnon')?.checked;
  const ex = $('#ex');
  const exName = ex && ex.selectedOptions[0] ? ex.selectedOptions[0].textContent : '';
  $('#fbSend').disabled = true; msg.textContent = 'Đang gửi…';
  try {
    await api.addDoc(api.collection(api.db, 'feedback'), {
      text: text.slice(0, 3000), name: $('#fbName').value.trim().slice(0, 80),
      email: anon ? null : user.email, ex: exName.slice(0, 120),
      ts: api.serverTimestamp(), ua: navigator.userAgent.slice(0, 200), done: false
    });
    $('#fbText').value = ''; msg.textContent = '✔ Đã gửi. Cảm ơn bạn đã góp ý!';
    setTimeout(() => { dlg.style.display = 'none'; }, 1400);
  } catch (e) { msg.textContent = 'Gửi không được: ' + (e.code || e.message); }
  $('#fbSend').disabled = false;
}

fbBtn.onclick = openDlg;
$('#fbClose').onclick = () => { dlg.style.display = 'none'; };
dlg.addEventListener('click', e => { if (e.target === dlg) dlg.style.display = 'none'; });
$('#fbSend').onclick = send;

if (cfg && cfg.apiKey) {
  try {
    const [app, auth, fs] = await Promise.all([
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-app.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-auth.js`),
      import(`https://www.gstatic.com/firebasejs/${V}/firebase-firestore.js`)
    ]);
    const a = app.initializeApp(cfg);
    api = { ...auth, ...fs, auth: auth.getAuth(a), db: fs.getFirestore(a) };
    renderAcct();
    countVisit();
    auth.onAuthStateChanged(api.auth, u => { user = u; renderAcct(); if (u) countLogin(u); });
  } catch (e) { console.warn('Firebase chưa sẵn sàng', e); }
}
