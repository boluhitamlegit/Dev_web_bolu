const WAKTU_KUNCI_LAYAR = 5 * 60 * 1000;   
const WAKTU_LOGOUT_TOTAL = 15 * 60 * 1000;

let lockTimer;
let logoutTimer;
let lastActivityTime = 0;
let isProcessingAuth = false;
async function hashPIN(pin) {
    const utf8 = new TextEncoder().encode(pin);
    const hashBuffer = await crypto.subtle.digest('SHA-256', utf8);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

function setupActivityListeners() {
    ['mousedown', 'mousemove', 'keypress', 'scroll', 'touchstart'].forEach(evt => {
        document.addEventListener(evt, resetActivityTimer, { passive: true });
    });
}
function resetActivityTimer() {
    if (!sesiAktif) return;
    
    let now = Date.now();
    if (now - lastActivityTime < 2000) return; 
    lastActivityTime = now;
    
    clearTimeout(lockTimer);
    clearTimeout(logoutTimer);
    
    lockTimer = setTimeout(kunciLayar, WAKTU_KUNCI_LAYAR);
    logoutTimer = setTimeout(() => {
        if(typeof showToast === 'function') showToast("Sesi habis karena tidak ada aktivitas. Sistem diamankan.", "error");
        logoutUser();
    }, WAKTU_LOGOUT_TOTAL);
}

function kunciLayar() {
    if (!sesiAktif) return;
    document.getElementById('lock-username').innerText = sesiAktif.username;
    document.getElementById('unlock-pin').value = '';
    const modalLock = document.getElementById('lock-screen-modal');
    modalLock.style.display = 'flex';
    requestAnimationFrame(() => modalLock.classList.add('show'));
}

window.addEventListener('offline', () => {
    if (sesiAktif) {
        kunciLayar();
        if(typeof showToast === 'function') showToast("Koneksi terputus! Layar dikunci demi keamanan.", "error");
    }
});

async function bukaKunciLayar() { 
    if (isProcessingAuth) return;
    isProcessingAuth = true;

    let pinInput = document.getElementById('unlock-pin').value;
    let userTerkini = daftarUser.find(u => u.id === sesiAktif.id);
    
    if (!userTerkini) {
        logoutUser();
        isProcessingAuth = false;
        if(typeof showToast === 'function') return showToast("Sesi tidak valid, sistem mengamankan data. Harap login ulang.", "error");
        return;
    }

    let hashedInput = await hashPIN(pinInput);
    if (hashedInput === userTerkini.pin || pinInput === userTerkini.pin) {
        tutupModal('lock-screen-modal');
        resetActivityTimer();
        if(typeof showToast === 'function') showToast("Kunci layar dibuka", "success");
    } else {
        if(typeof showToast === 'function') showToast("PIN Salah!", "error");
        document.getElementById('unlock-pin').value = '';
    }
    
    setTimeout(() => { isProcessingAuth = false; }, 500);
}

async function prosesLogin() { 
    if (isProcessingAuth) return;
    isProcessingAuth = true;

    let lockedTime = parseInt(localStorage.getItem('bs_lock_time')) || 0;
    if (Date.now() < lockedTime) {
        let sisaWaktu = Math.ceil((lockedTime - Date.now()) / 1000);
        isProcessingAuth = false;
        if(typeof showToast === 'function') return showToast(`Sistem terkunci dari spam. Coba lagi dalam ${sisaWaktu} detik`, "error");
        return;
    } else {
        localStorage.removeItem('bs_lock_time'); 
    }

    let rawU = document.getElementById('login-user').value.trim();
    let p = document.getElementById('login-pin').value.trim();
    let u = rawU.replace(/[^a-zA-Z0-9 _.-]/g, '');

    if (!u || !p) {
        isProcessingAuth = false;
        if(typeof showToast === 'function') return showToast("Username dan PIN harus diisi!", "error");
        return;
    }
    let searchUser = u.toLowerCase();
    let hashedInputPIN = await hashPIN(p);
    
    let userAktif = daftarUser.find(x => 
        x.username.toLowerCase() === searchUser && 
        (x.pin === hashedInputPIN || x.pin === p) 
    );
    
    if (userAktif) {
        localStorage.removeItem('bs_fail_count');
        let safeUser = JSON.parse(JSON.stringify(userAktif));
        delete safeUser.pin; 
        
        buatSesiAktif(safeUser);
    } else {
        let currentFail = parseInt(localStorage.getItem('bs_fail_count')) || 0;
        currentFail++;
        localStorage.setItem('bs_fail_count', currentFail);
        
        if (currentFail >= 5) {
            localStorage.setItem('bs_lock_time', Date.now() + 30000); 
            localStorage.removeItem('bs_fail_count'); 
            if(typeof showToast === 'function') showToast("Terlalu banyak Percobaan. Sistem terkunci 30 detik!", "error");
        } else {
            if(typeof showToast === 'function') showToast(`Username atau PIN salah! (Peringatan: ${currentFail}/5)`, "error");
        }
    }
    
    setTimeout(() => { isProcessingAuth = false; }, 800);
}

function buatSesiAktif(userObj) {
    sesiAktif = userObj;
    
    document.getElementById('auth-screen').style.display = 'none';
    document.getElementById('main-header').style.display = 'flex';
    
    const logPetugas = document.getElementById('log-petugas');
    const chkPetugas = document.getElementById('chk-petugas');
    if(logPetugas) logPetugas.value = userObj.username;
    if(chkPetugas) chkPetugas.value = userObj.username;
    
    document.getElementById('display-user-name').innerText = userObj.username;
    const ownerMenu = document.getElementById('owner-menu');
    const bottomNav = document.getElementById('bottom-nav-pegawai');

    if (userObj.role === "owner") {
        document.body.classList.remove('pegawai-mode');
        document.body.classList.add('owner-mode');
        if (ownerMenu) ownerMenu.style.display = 'flex';
        if (bottomNav) bottomNav.style.display = 'flex';
    } else {
        document.body.classList.add('pegawai-mode');
        if (ownerMenu) ownerMenu.style.display = 'none';
        if (bottomNav) bottomNav.style.display = 'flex';
    }
    
    let lastPage = localStorage.getItem('activePageBoluSakinah') || 'page-home';
    if(typeof bukaPage === 'function') bukaPage('page-home', document.querySelector('[onclick*="page-home"]'));
    renderHomeMenu();
    
    if(typeof updateAutoNoAdonan === 'function') updateAutoNoAdonan();
    
    resetActivityTimer();
    setTimeout(() => {
        if (typeof renderPesanan === 'function') renderPesanan();
        if (typeof renderPenjualan === 'function') renderPenjualan();
        if (typeof renderChecklistHistory === 'function') renderChecklistHistory();
    }, 300);
}
function renderHomeMenu() {
    if (!sesiAktif) return;
    
    const userText = document.getElementById('home-user-text');
    const cabangText = document.getElementById('home-cabang-text');
    if(userText) userText.innerText = sesiAktif.username;
    if(cabangText) cabangText.innerText = sesiAktif.cabang;

    let gridEl = document.getElementById('home-grid-menu');
    if (!gridEl) return;
    
    let daftarMenuStruktur = [
        { id: 'page-penjualan', name: 'Kasir Penjualan', icon: 'fa-cash-register', bg: '#b9ff66' },
        { id: 'page-pesanan', name: 'Rekap Pesanan', icon: 'fa-clipboard-list', bg: '#e0f2fe' },
        { id: 'page-checklist', name: 'Checklist Bahan', icon: 'fa-clipboard-check', bg: '#f3e8ff' },
        { id: 'page-hpp', name: 'Pembelian Bahan', icon: 'fa-boxes', bg: '#ffedd5', ownerOnly: true },
        { id: 'page-dashboard', name: 'Dashboard Laba', icon: 'fa-chart-pie', bg: '#ccfbf1', ownerOnly: true },
        { id: 'page-kas', name: 'Buku Kas', icon: 'fa-wallet', bg: '#fee2e2', ownerOnly: true },
        { id: 'page-pengaturan', name: 'Database Master', icon: 'fa-tools', bg: '#f1f5f9', ownerOnly: true }
    ];
    gridEl.innerHTML = daftarMenuStruktur
        .filter(m => !(m.ownerOnly && sesiAktif.role !== 'owner'))
        .map(m => `
            <div class="accurate-menu-btn" onclick="bukaPage('${m.id}', null)">
                <div class="icon-wrapper" style="background: ${m.bg}; color: var(--primary);">
                    <i class="fas ${m.icon}"></i>
                </div>
                <span>${m.name}</span>
            </div>
        `).join('');
}

function cekSesiLogin() {
    localStorage.removeItem('bs_session_user');
    sessionStorage.removeItem('bs_session_user');
    if (!sesiAktif) {
        document.getElementById('auth-screen').style.display = 'flex';
        document.getElementById('main-header').style.display = 'none';
    }
}

function bukaProfileMenu() {
    if (!sesiAktif) return;
    document.getElementById('profile-dropdown-name').innerText = sesiAktif.username;
    document.getElementById('profile-dropdown-role').innerText = sesiAktif.role === 'owner' ? 'Owner / Admin' : 'Pegawai (' + sesiAktif.cabang + ')';
    const modal = document.getElementById('modal-profile-menu');
    modal.style.display = 'flex';
    requestAnimationFrame(() => modal.classList.add('show'));
}

function logoutUser() {
    sesiAktif = null;
    localStorage.removeItem('activePageBoluSakinah'); 
    
    let authScreen = document.getElementById('auth-screen');
    let mainHeader = document.getElementById('main-header');
    if(authScreen) authScreen.style.display = 'flex';
    if(mainHeader) mainHeader.style.display = 'none';
    
    let loginUser = document.getElementById('login-user');
    let loginPin = document.getElementById('login-pin');
    if(loginUser) loginUser.value = '';
    if(loginPin) loginPin.value = '';
    
    if(typeof tutupModal === 'function') {
        tutupModal('lock-screen-modal');
        tutupModal('modal-profile-menu');
    }
    
    clearTimeout(lockTimer);
    clearTimeout(logoutTimer);
    
    if(typeof showToast === 'function') showToast("Berhasil Keluar dari Sistem", "success");
}

function bukaModalAdminAuth() {
    let ulCabang = document.getElementById('list-cabang-admin');
    if(ulCabang) {
        ulCabang.innerHTML = daftarCabang.map((c, i) => `
            <li style="display:flex; justify-content:space-between; padding:8px 10px; background:#fff; margin-bottom:5px; border-radius:6px; border:1px solid #eee; align-items:center;">
                ${escapeHTML(c)} <button class="btn-danger" style="padding:4px 8px; font-size:10px; border:none; background:transparent; color:var(--danger);" onclick="hapusCabang(${i})"><i class="fas fa-trash"></i></button>
            </li>
        `).join('');
    }
    
    let selCabangPegawai = document.getElementById('new-pegawai-cabang');
    if(selCabangPegawai) {
        let options = ['<option value="">-- Pilih Cabang --</option>'];
        options.push(...daftarCabang.map(c => `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`));
        selCabangPegawai.innerHTML = options.join('');
    }
    
    let ulPegawai = document.getElementById('list-akun-pegawai');
    if(ulPegawai) {
        ulPegawai.innerHTML = daftarUser.map((u, i) => {
            let badgeRole = u.role === 'owner' 
                ? '<span style="background:var(--primary); color:var(--secondary); padding:2px 6px; border-radius:4px; font-size:10px; font-weight:800; margin-left:5px;">OWNER</span>' 
                : '<span style="background:var(--accent); color:var(--text-muted); padding:2px 6px; border-radius:4px; font-size:10px; font-weight:800; margin-left:5px;">PEGAWAI</span>';

            let infoPin = `<button class="btn" style="background: #fee2e2; color: #b91c1c; padding: 4px 8px; border-radius: 6px; font-weight: 800; border: 1px dashed #ef4444; font-size: 11px; cursor: pointer;" onclick="resetPinPegawai(${i}, '${escapeHTML(u.username)}')">
                <i class="fas fa-sync-alt"></i> Reset PIN ke 1234
            </button>`;

            return `
            <li style="display:flex; justify-content:space-between; padding:12px; border-bottom:1px solid var(--border-light); align-items:center; background: ${u.role === 'owner' ? '#f8fafc' : '#fff'};">
                <div style="line-height: 1.6;">
                    <b style="color:var(--primary); font-size:14px;">${escapeHTML(u.username)}</b> ${badgeRole}<br>
                    <span style="font-size:11.5px; color:var(--text-muted);"><i class="fas fa-store"></i> ${escapeHTML(u.cabang)}</span><br>
                    ${infoPin}
                </div>
                <button class="btn-danger" onclick="hapusPegawai(${i}, '${u.role}')" title="Hapus Akun" style="padding: 10px; border-radius: 8px;"><i class="fas fa-trash"></i></button>
            </li>`;
        }).join('');
    }
    
    if (typeof renderPelangganList === 'function') renderPelangganList();
    const modal = document.getElementById('admin-auth-modal');
    if(modal) {
        modal.style.display = 'flex'; 
        requestAnimationFrame(() => modal.classList.add('show'));
    }
}

async function tambahOwnerBaru() {
    if (isProcessingAuth) return;
    
    let u = document.getElementById('new-owner-user').value.trim();
    let p = document.getElementById('new-owner-pin').value.trim();
    
    if(!u || !p) return (typeof showToast === 'function') && showToast("Username dan PIN Owner harus diisi!", "error");
    if(daftarUser.some(x => x.username.toLowerCase() === u.toLowerCase())) return (typeof showToast === 'function') && showToast("Username sudah dipakai!", "error");

    isProcessingAuth = true;
    let hashedPin = await hashPIN(p); 

    daftarUser.push({ id: "usr_own_" + Date.now(), username: u, pin: hashedPin, cabang: "Pusat/Semua", role: "owner", tgl_daftar: new Date().toISOString().slice(0,10) });
    
    if(typeof saveData === 'function') saveData();
    document.getElementById('new-owner-user').value = '';
    document.getElementById('new-owner-pin').value = '';
    bukaModalAdminAuth(); 
    if(typeof showToast === 'function') showToast("Akun Owner Baru Berhasil Ditambahkan!", "success");
    
    setTimeout(() => { isProcessingAuth = false; }, 1000);
}

async function tambahPegawaiBaru() {
    if (isProcessingAuth) return;
    
    let u = document.getElementById('new-pegawai-user').value.trim();
    let c = document.getElementById('new-pegawai-cabang').value;
    
    if(!u || !c) return (typeof showToast === 'function') && showToast("Username dan Cabang harus diisi!", "error");
    if(daftarUser.some(x => x.username.toLowerCase() === u.toLowerCase())) return (typeof showToast === 'function') && showToast("Username sudah dipakai, pilih nama lain!", "error");

    isProcessingAuth = true;
    let defaultHashedPin = await hashPIN("1234");
    
    daftarUser.push({ id: "usr_" + Date.now(), username: u, pin: defaultHashedPin, cabang: c, role: "pegawai", tgl_daftar: new Date().toISOString().slice(0,10) });
    
    if(typeof saveData === 'function') saveData();
    document.getElementById('new-pegawai-user').value = '';
    bukaModalAdminAuth();
    if(typeof showToast === 'function') showToast("Akun Pegawai Baru Berhasil Dibuat!", "success");
    
    setTimeout(() => { isProcessingAuth = false; }, 1000);
}

function hapusPegawai(idx, role) {
    if(role === 'owner') {
        let ownerCount = daftarUser.filter(x => x.role === 'owner').length;
        if(ownerCount <= 1) return (typeof showToast === 'function') && showToast("Gagal! Harus ada minimal 1 akun Owner di sistem.", "error");
    }
    if(typeof confirmDelete === 'function') {
        confirmDelete("Hapus akun ini secara permanen?", () => {
            daftarUser.splice(idx, 1); 
            if(typeof saveData === 'function') saveData(); 
            bukaModalAdminAuth();
        });
    }
}

async function resetPinPegawai(idx, namaPegawai) {
    if (confirm(`Apakah Anda yakin ingin me-reset PIN milik ${namaPegawai} menjadi 1234?`)) {
        let hashedDefault = await hashPIN("1234");
        daftarUser[idx].pin = hashedDefault;
        if(typeof saveData === 'function') saveData();
        if(typeof showToast === 'function') showToast(`PIN ${namaPegawai} berhasil direset ke 1234`, "success");
        bukaModalAdminAuth();
    }
}

function tambahCabangBaru() { 
    let input = document.getElementById('input-cabang-baru'); 
    let val = input.value.trim(); 
    if(!val) return; 
    if(daftarCabang.includes(val)) return (typeof showToast === 'function') && showToast("Cabang sudah ada!", "error"); 
    daftarCabang.push(val); 
    input.value = ''; 
    if(typeof saveData === 'function') saveData(); 
    bukaModalAdminAuth(); 
    if(typeof showToast === 'function') showToast("Cabang ditambahkan", "success"); 
}

function hapusCabang(idx) { 
    if(typeof confirmDelete === 'function') {
        confirmDelete("Hapus cabang ini?", () => { 
            daftarCabang.splice(idx, 1); 
            if(typeof saveData === 'function') saveData(); 
            bukaModalAdminAuth(); 
        }); 
    }
}

function bukaModalGantiPinUser() {
    let oldPinEl = document.getElementById('change-pin-old');
    let newPinEl = document.getElementById('change-pin-new');
    if(oldPinEl) oldPinEl.value = '';
    if(newPinEl) newPinEl.value = '';
    
    if(typeof updatePwaUI === 'function') updatePwaUI(); 
    const modal = document.getElementById('modal-ganti-pin-user');
    if (modal) {
        modal.style.display = 'flex';
        requestAnimationFrame(() => modal.classList.add('show'));
    }
}

async function eksekusiGantiPin() {
    if (isProcessingAuth) return;
    
    let pinLama = document.getElementById('change-pin-old').value;
    let pinBaru = document.getElementById('change-pin-new').value;

    if (!pinLama || !pinBaru) return (typeof showToast === 'function') && showToast("Semua kolom harus diisi!", "error");
    if (pinBaru.length < 4) return (typeof showToast === 'function') && showToast("PIN baru minimal 4 digit!", "error");

    isProcessingAuth = true;
    let userIdx = daftarUser.findIndex(u => u.id === sesiAktif.id);

    if (userIdx !== -1) {
        let hashedPinLama = await hashPIN(pinLama);
        let hashedPinBaru = await hashPIN(pinBaru);
        
        if (daftarUser[userIdx].pin !== hashedPinLama && daftarUser[userIdx].pin !== pinLama) {
            isProcessingAuth = false;
            return (typeof showToast === 'function') && showToast("PIN lama yang Anda masukkan salah!", "error");
        }
        
        daftarUser[userIdx].pin = hashedPinBaru;
        
        try {
            if (typeof isFirebaseReady !== 'undefined' && isFirebaseReady && typeof db !== 'undefined') {
                await db.collection('bolu_sakinah').doc('auth_data').set({
                    daftarUser: daftarUser,
                    daftarCabang: daftarCabang,
                    daftarToken: daftarToken
                }, { merge: true });
                if(typeof showToast === 'function') showToast("PIN berhasil diperbarui & dienkripsi ke Cloud!", "success");
            } else {
                if(typeof showToast === 'function') showToast("PIN tersimpan secara lokal (Mode Offline)", "success");
            }
        } catch (e) {
            if(typeof showToast === 'function') showToast("Gagal menyambung ke Cloud", "error");
        } finally {
            if(typeof saveToLocal === 'function') saveToLocal();
            if(typeof tutupModal === 'function') tutupModal('modal-ganti-pin-user');
        }
    }
    setTimeout(() => { isProcessingAuth = false; }, 1000);
}
setTimeout(() => {
    const inputUser = document.getElementById('login-user');
    const inputPinLgn = document.getElementById('login-pin');
    const inputUnlock = document.getElementById('unlock-pin');
    
    if (inputUser) {
        inputUser.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') {
                e.preventDefault();
                if(this.value.trim() !== '' && inputPinLgn) inputPinLgn.focus();
            }
        });
    }
    if (inputPinLgn) {
        inputPinLgn.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') { e.preventDefault(); prosesLogin(); }
        });
    }
    if (inputUnlock) {
        inputUnlock.addEventListener('keypress', function(e) {
            if (e.key === 'Enter') { e.preventDefault(); bukaKunciLayar(); }
        });
    }
}, 500);
