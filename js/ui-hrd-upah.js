let dataAbsensi = []; 

window.renderAbsensi = async function() {
    const listBody = document.getElementById('tabel-absensi-body');
    if (!listBody) return;
//
    // 1. Tarik Konfigurasi Jam Kerja dari Cloud secara Real-Time
    let config = {};
    if (typeof db !== 'undefined' && isFirebaseReady) {
        try {
            let doc = await db.collection('pengaturan').doc('jam_kerja').get();
            if (doc.exists) config = doc.data();
        } catch (e) { console.warn("Gagal menarik config jam kerja", e); }
    }

    // 2. Deklarasi Parameter Waktu & Toleransi
    let jMasuk = config.jam_masuk || "08:00";
    let toleransi = parseInt(config.toleransi) || 15;
    let jIsMulai = config.ist_mulai || "12:00";
    let jIsSelesai = config.ist_selesai || "13:00";
    let jPulang = config.jam_pulang || "17:00";
    let statusHariIni = config.status_hari || "aktif";

    const toMins = (t) => { let [h,m] = t.split(':'); return parseInt(h)*60 + parseInt(m); };
    let mMasuk = toMins(jMasuk);
    let mIsMulai = toMins(jIsMulai);
    let mIsSelesai = toMins(jIsSelesai);
    let mPulang = toMins(jPulang);

    let userRole = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.role : 'guest';
    let userCabang = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.cabang : "Pusat Tasikmalaya";
    let username = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.username : "";
    
    let tglFilterEl = document.getElementById('filter-tgl-absensi');
    let targetDate = (tglFilterEl && tglFilterEl.value) ? tglFilterEl.value : (typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10));
    if(tglFilterEl && !tglFilterEl.value) tglFilterEl.value = targetDate;
    
    let headerDateEl = document.getElementById('header-date-absensi');
    if(headerDateEl) {
        let optionsDate = { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' };
        headerDateEl.innerText = "Periode: " + new Date(targetDate).toLocaleDateString('id-ID', optionsDate);
    }

    // 3. UI Kontrol Filter
    let selectOwner = document.getElementById('filter-cabang-owner-absensi');
    let selectStatus = document.getElementById('filter-status-absensi');
    let filterCabang = "";
    let filterStatus = selectStatus ? selectStatus.value : "semua";
    let wrapTgl = document.getElementById('filter-box-tgl');
    let wrapCabang = document.getElementById('wrapper-cabang-absensi');
    let divPegawai = document.getElementById('filter-cabang-pegawai-absensi');
    let cardBelum = document.getElementById('card-sum-belum');
    let panelAdmin = document.getElementById('panel-aksi-absensi-admin');
    let panelPegawai = document.getElementById('panel-aksi-absensi-pegawai');

    if (userRole === 'owner') {
        if (divPegawai) divPegawai.style.display = 'none';
        if (selectOwner) {
            selectOwner.style.display = 'block';
            if (selectOwner.options.length === 0 && typeof daftarCabang !== 'undefined') {
                selectOwner.innerHTML = `<option value="semua">-- Semua Cabang --</option>`;
                daftarCabang.forEach(c => selectOwner.innerHTML += `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`);
            }
            filterCabang = selectOwner.value;
        }
        if(wrapTgl) wrapTgl.style.display = "block";
        if(wrapCabang) wrapCabang.style.display = "block";
        if(cardBelum) cardBelum.style.display = "flex";
        if(panelAdmin) panelAdmin.style.display = "block";
        if(panelPegawai) panelPegawai.style.display = "none";
    } else {
        if (selectOwner) selectOwner.style.display = 'none';
        if (divPegawai) {
            divPegawai.style.display = 'flex';
            divPegawai.innerHTML = `<i class="fas fa-store" style="margin-right:8px; color:var(--text-muted);"></i> ${escapeHTML(userCabang)}`;
        }
        filterCabang = userCabang;
        if(wrapTgl) wrapTgl.style.display = "none";
        if(wrapCabang) wrapCabang.style.display = "block";
        if(cardBelum) cardBelum.style.display = "none";
        if(panelAdmin) panelAdmin.style.display = "none";
        if(panelPegawai) panelPegawai.style.display = "block";
    }

    // 4. ALGORITMA KALKULATOR STATUS (OTAK UTAMA)
    function hitungStatusAbsen(userScans, tglDiperiksa) {
        let waktuMasuk = null, waktuKembali = null, waktuPulang = null;
        
        // Memecah scan ke dalam 3 Gate
        userScans.sort().forEach(jam => {
            let m = toMins(jam);
            if (m >= mMasuk - 60 && m < mIsMulai) { if (!waktuMasuk) waktuMasuk = jam; }
            else if (m >= mIsMulai && m < mPulang - 60) { if (!waktuKembali) waktuKembali = jam; }
            else if (m >= mPulang - 60) { waktuPulang = jam; } // Ambil yang paling terakhir untuk pulang
        });

        let nowStr = new Date().toLocaleTimeString('id-ID', {hour12:false}).slice(0,5);
        let hariIniStr = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
        let isPastDay = tglDiperiksa < hariIniStr;
        let nowMins = isPastDay ? 1440 : toMins(nowStr); // Jika hari sudah lewat, anggap jam 23:59

        let statusBadge = "BELUM HADIR";
        let theme = { bg: '#f1f5f9', color: '#64748b', border: '#cbd5e1', icon: 'fa-clock', text: 'BELUM SCAN' };

        if (statusHariIni === 'libur') {
            statusBadge = "LIBUR";
            theme = { bg: '#fef2f2', color: '#dc2626', border: '#fca5a5', icon: 'fa-calendar-times', text: 'LIBUR' };
        } else if (!waktuMasuk) {
            if (nowMins > mMasuk + 60) {
                statusBadge = "ALPA";
                theme = { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5', icon: 'fa-times-circle', text: 'ALPA' };
            }
        } else {
            let isTelatPagi = toMins(waktuMasuk) > mMasuk + toleransi;

            if (nowMins >= mIsMulai && nowMins < mIsSelesai) {
                statusBadge = "SEDANG ISTIRAHAT";
                theme = { bg: '#fef3c7', color: '#d97706', border: '#fcd34d', icon: 'fa-utensils', text: 'ISTIRAHAT' };
            } else if (nowMins >= mIsSelesai && nowMins < mPulang) {
                if (!waktuKembali) {
                    statusBadge = "BELUM KEMBALI";
                    theme = { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5', icon: 'fa-user-clock', text: 'BLM KEMBALI' };
                } else {
                    let isTelatSiang = toMins(waktuKembali) > mIsSelesai + toleransi;
                    if (isTelatSiang) {
                        statusBadge = "KEMBALI TELAT";
                        theme = { bg: '#ffedd5', color: '#ea580c', border: '#fdba74', icon: 'fa-exclamation-triangle', text: 'KEMBALI TELAT' };
                    } else {
                        statusBadge = isTelatPagi ? "TERLAMBAT PAGI" : "HADIR AKTIF";
                        theme = isTelatPagi ? { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5', icon: 'fa-exclamation-circle', text: 'TELAT PAGI' } : { bg: '#dcfce7', color: '#16a34a', border: '#86efac', icon: 'fa-user-check', text: 'HADIR' };
                    }
                }
            } else if (nowMins >= mPulang) {
                if (!waktuPulang) {
                    if (nowMins > mPulang + 180) { // Toleransi 3 Jam setelah jam pulang
                        if (!waktuKembali) {
                            statusBadge = "SETENGAH HARI";
                            theme = { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5', icon: 'fa-user-alt-slash', text: '1/2 HARI' };
                        } else {
                            statusBadge = "LUPA ABSEN PULANG";
                            theme = { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5', icon: 'fa-question-circle', text: 'LUPA PULANG' };
                        }
                    } else {
                        statusBadge = "BELUM PULANG";
                        theme = { bg: '#fef3c7', color: '#d97706', border: '#fcd34d', icon: 'fa-door-open', text: 'BLM PULANG' };
                    }
                } else {
                    if (toMins(waktuPulang) < mPulang) {
                        statusBadge = "PULANG CEPAT";
                        theme = { bg: '#ffedd5', color: '#ea580c', border: '#fdba74', icon: 'fa-running', text: 'PLG CEPAT' };
                    } else {
                        statusBadge = "SELESAI TUNTAS";
                        theme = { bg: '#dcfce7', color: '#16a34a', border: '#86efac', icon: 'fa-check-double', text: 'SELESAI' };
                    }
                }
            } else {
                statusBadge = isTelatPagi ? "TERLAMBAT PAGI" : "HADIR AKTIF";
                theme = isTelatPagi ? { bg: '#fee2e2', color: '#dc2626', border: '#fca5a5', icon: 'fa-exclamation-circle', text: 'TELAT PAGI' } : { bg: '#dcfce7', color: '#16a34a', border: '#86efac', icon: 'fa-user-check', text: 'HADIR' };
            }
        }
        return { wMasuk: waktuMasuk, wKembali: waktuKembali, wPulang: waktuPulang, status: statusBadge, theme: theme };
    }

    let totalHadir = 0; let totalTelat = 0; let totalBelum = 0;
    let cardsHtml = '';
    let renderedData = [];

    // 5. Eksekusi Render berdasarkan Role
    if (userRole === 'owner') {
        let listPegawai = (typeof daftarUser !== 'undefined' ? daftarUser : []).filter(u => u.role === 'pegawai');
        if (filterCabang !== 'semua' && filterCabang !== '') listPegawai = listPegawai.filter(u => u.cabang === filterCabang);

        listPegawai.forEach(pegawai => {
            let userScans = dataAbsensi.filter(a => a.user === pegawai.username && a.tgl === targetDate).map(a => a.jam_masuk);
            let res = hitungStatusAbsen(userScans, targetDate);

            if (filterStatus === "semua" ||
               (filterStatus === "Hadir" && (res.status.includes("HADIR") || res.status.includes("SELESAI") || res.status.includes("ISTIRAHAT"))) ||
               (filterStatus === "Terlambat" && res.status.includes("TELAT")) ||
               (filterStatus === "Belum" && (res.status.includes("BELUM") || res.status.includes("ALPA") || res.status.includes("LUPA") || res.status.includes("HARI")))
            ) {
                renderedData.push({ nama: pegawai.username, cabang: pegawai.cabang, res: res });
            }

            // Hitung Rekap Global
            if (res.status.includes("ALPA") || res.status.includes("BELUM HADIR") || res.status.includes("SETENGAH HARI") || res.status.includes("LUPA")) totalBelum++;
            else if (res.status.includes("TELAT") || res.status.includes("TERLAMBAT")) totalTelat++;
            else if (res.status !== "LIBUR") totalHadir++;
        });
        renderedData.sort((a,b) => a.nama.localeCompare(b.nama));
    } 
    else {
        let inputBulanPegawai = document.getElementById('filter-bulan-pegawai-absensi');
        let isBulanLama = inputBulanPegawai && inputBulanPegawai.value !== "";
        let hariIniStr = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
        
        let prosesLoopTgl = (iterDate) => {
            let offset = iterDate.getTimezoneOffset() * 60000;
            let tglStr = (new Date(iterDate - offset)).toISOString().slice(0, 10);
            if (tglStr > hariIniStr) return;

            let userScans = dataAbsensi.filter(a => a.user === username && a.tgl === tglStr).map(a => a.jam_masuk);
            let res = hitungStatusAbsen(userScans, tglStr);

            if (filterStatus === "semua" ||
               (filterStatus === "Hadir" && (res.status.includes("HADIR") || res.status.includes("SELESAI") || res.status.includes("ISTIRAHAT"))) ||
               (filterStatus === "Terlambat" && res.status.includes("TELAT")) ||
               (filterStatus === "Belum" && (res.status.includes("BELUM") || res.status.includes("ALPA") || res.status.includes("LUPA") || res.status.includes("HARI")))
            ) {
                let displayTgl = new Date(tglStr).toLocaleDateString('id-ID', {weekday:'short', day:'numeric', month:'short', year:'numeric'});
                renderedData.push({ tgl_display: displayTgl, res: res });
            }
            if (res.status.includes("ALPA") || res.status.includes("BELUM HADIR") || res.status.includes("SETENGAH HARI") || res.status.includes("LUPA")) totalBelum++;
            else if (res.status.includes("TELAT") || res.status.includes("TERLAMBAT")) totalTelat++;
            else if (res.status !== "LIBUR") totalHadir++;
        };

        if (isBulanLama) {
            let thn = parseInt(inputBulanPegawai.value.split('-')[0]);
            let bln = parseInt(inputBulanPegawai.value.split('-')[1]) - 1;
            let jmlHari = new Date(thn, bln + 1, 0).getDate();
            for (let i = jmlHari; i >= 1; i--) prosesLoopTgl(new Date(thn, bln, i));
        } else {
            let dObj = new Date();
            for (let i = 0; i < 7; i++) {
                let iterDate = new Date(dObj);
                iterDate.setDate(dObj.getDate() - i);
                prosesLoopTgl(iterDate);
            }
        }
    }

    // 6. Cetak UI ke Layar
    if (renderedData.length === 0) {
        cardsHtml = `<div style="text-align:center; padding:40px 20px; font-weight:700; color:var(--text-muted); font-size:13px; background:#ffffff; border-radius:12px; border:2px dashed var(--border);"><i class="fas fa-folder-open" style="font-size:24px; margin-bottom:10px; color:var(--border);"></i><br>Tidak ada data absensi untuk filter ini.</div>`;
    } else {
        cardsHtml = renderedData.map((d) => {
            let { res } = d;
            let sTheme = res.theme;
            return `
            <div style="background: #ffffff; border: 1px solid var(--border); border-radius: 12px; padding: 15px; box-shadow: 2px 2px 0 var(--border); display: flex; align-items: center; justify-content: space-between;">
                <div style="display: flex; align-items: center; gap: 12px;">
                    <div style="width: 42px; height: 42px; border-radius: 10px; background: ${sTheme.bg}; color: ${sTheme.color}; display: flex; align-items: center; justify-content: center; font-size: 18px; border: 1px solid ${sTheme.border};">
                        <i class="fas ${sTheme.icon}"></i>
                    </div>
                    <div>
                        <div style="font-size: 14px; font-weight: 900; color: var(--primary); margin-bottom: 2px;">${escapeHTML(d.nama || d.tgl_display)}</div>
                        <div style="font-size: 11px; color: var(--text-muted); font-weight: 700;"><i class="fas ${d.nama ? 'fa-store' : 'fa-calendar'}" style="margin-right: 4px;"></i>${escapeHTML(d.cabang || 'Riwayat Harian')}</div>
                        <div style="font-size: 10.5px; font-weight: 800; color: var(--text-muted); margin-top: 6px; display: flex; gap: 10px;">
                            <span title="Jam Masuk" style="color: ${res.wMasuk ? 'var(--primary)' : 'var(--text-muted)'}"><i class="fas fa-sign-in-alt"></i> ${res.wMasuk || '--:--'}</span>
                            <span title="Kembali Istirahat" style="color: ${res.wKembali ? 'var(--primary)' : 'var(--text-muted)'}"><i class="fas fa-utensils"></i> ${res.wKembali || '--:--'}</span>
                            <span title="Jam Pulang" style="color: ${res.wPulang ? 'var(--primary)' : 'var(--text-muted)'}"><i class="fas fa-sign-out-alt"></i> ${res.wPulang || '--:--'}</span>
                        </div>
                    </div>
                </div>
                <div style="display: flex; flex-direction: column; align-items: flex-end; gap: 6px;">
                    <span style="background: ${sTheme.bg}; color: ${sTheme.color}; border: 1px solid ${sTheme.border}; padding: 4px 8px; border-radius: 6px; font-size: 10px; font-weight: 900; letter-spacing: 0.5px;">${sTheme.text}</span>
                </div>
            </div>`;
        }).join('');
    }

    listBody.innerHTML = cardsHtml;
    let elHadir = document.getElementById('sum-absen-hadir');
    let elTelat = document.getElementById('sum-absen-telat');
    let elBelum = document.getElementById('sum-absen-belum'); 
    if(elHadir) elHadir.innerText = totalHadir;
    if(elTelat) elTelat.innerText = totalTelat;
    if(elBelum) elBelum.innerText = totalBelum;
}

async function cetakPDFAbsensi() {
    let ready = typeof initPdfModules === 'function' ? await initPdfModules() : true;
    if (!ready) return;

    let tglFilterEl = document.getElementById('filter-tgl-absensi');
    let targetDate = (tglFilterEl && tglFilterEl.value) ? tglFilterEl.value : new Date().toISOString().slice(0,10);
    let thn = targetDate.split('-')[0];
    let bln = targetDate.split('-')[1];
    let periodeStr = thn + "-" + bln; 
    
    let selectOwner = document.getElementById('filter-cabang-owner-absensi');
    let targetCabang = selectOwner ? selectOwner.value : "semua";
    
    if (typeof showLoading === 'function') showLoading('Menyiapkan Laporan PDF...');

    setTimeout(() => {
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF('p', 'mm', 'a4');
        
        let listPegawai = (typeof daftarUser !== 'undefined' ? daftarUser : []).filter(u => u.role === 'pegawai');
        if (targetCabang !== 'semua' && targetCabang !== '') {
            listPegawai = listPegawai.filter(u => u.cabang === targetCabang);
        }
        listPegawai.sort((a,b) => a.username.localeCompare(b.username));

        doc.setFontSize(18); doc.setTextColor(25, 26, 35);
        doc.text("Laporan Absensi Bulanan", 14, 20);
        doc.setFontSize(11); doc.setTextColor(75, 75, 75);
        let namaBulan = new Date(thn, parseInt(bln)-1, 1).toLocaleDateString('id-ID', {month:'long', year:'numeric'});
        doc.text(`Periode: ${namaBulan} | Cabang: ${targetCabang === 'semua' ? 'Semua Cabang' : targetCabang}`, 14, 28);
        
        let tableData = [];
        let no = 1;
        
        let jmlHariBulan = new Date(thn, parseInt(bln), 0).getDate();
        let hariIniStr = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
        
        listPegawai.forEach(pegawai => {
            let hadir = 0, telat = 0, alpa = 0;
            
            for(let i=1; i<=jmlHariBulan; i++) {
                let iterDate = new Date(thn, parseInt(bln)-1, i);
                let offset = iterDate.getTimezoneOffset() * 60000;
                let tglStr = (new Date(iterDate - offset)).toISOString().slice(0, 10);
                if (tglStr > hariIniStr) continue; 

                let absenRecord = dataAbsensi.find(a => a.user === pegawai.username && a.tgl === tglStr);
                if(absenRecord) {
                    if(absenRecord.jam_masuk > "08:15") telat++;
                    else hadir++;
                } else {
                    alpa++;
                }
            }
            
            tableData.push([
                no++,
                pegawai.username,
                pegawai.cabang,
                hadir + " Hari",
                telat + " Hari",
                alpa + " Hari"
            ]);
        });

        if(tableData.length === 0) {
            tableData.push(["-", "Tidak ada data pegawai", "-", "-", "-", "-"]);
        }

        doc.autoTable({ 
            startY: 35, 
            head: [['No', 'Nama Pegawai', 'Cabang', 'Tepat Waktu', 'Terlambat', 'Belum/Alpa']], 
            body: tableData, 
            theme: 'grid', 
            headStyles: { fillColor: [25, 26, 35], textColor: [255, 255, 255] },
            styles: { fontSize: 9, font: 'helvetica' } 
        });
        
        doc.save(`Absensi_${targetCabang}_${periodeStr}.pdf`);
        if (typeof hideLoading === 'function') hideLoading();
        if (typeof showToast === 'function') showToast("Laporan Absensi Diunduh!", "success");
    }, 800);
}
window.tempFingerprintId = null; 

function mulaiDaftarJari() {
    let username = document.getElementById('new-pegawai-user').value.trim();
    if (!username) {
        return typeof showToast === 'function' ? showToast("Isi Username Pegawai terlebih dahulu!", "error") : alert("Isi Username!");
    }
    
    let statusDiv = document.getElementById('status-enroll-sensor');
    let btnDaftar = document.getElementById('btn-daftar-jari-pegawai');
    
    if(statusDiv) {
        statusDiv.style.display = 'block';
        statusDiv.style.color = "#d97706";
        statusDiv.style.background = "#fef3c7";
        statusDiv.style.borderColor = "#f59e0b";
        statusDiv.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menunggu jari <b>' + escapeHTML(username) + '</b> ditempel ke alat...';
    }
    if(btnDaftar) btnDaftar.disabled = true;

    if (typeof db !== 'undefined' && typeof isFirebaseReady !== 'undefined' && isFirebaseReady) {
        let hardwareRef = db.collection('hardware_control').doc('fingerprint');
        
        hardwareRef.set({
            mode: "ENROLL",
            target_user: username,
            status: "WAITING",
            timestamp: Date.now()
        }, { merge: true }).then(() => {
            console.log("[IoT Sinyal] Perintah ENROLL dikirim ke ESP32");
            
            let unsubscribeIoT = hardwareRef.onSnapshot((doc) => {
                let data = doc.data();
                if (data && data.status === "SUCCESS" && data.target_user === username) {
                    if(statusDiv) {
                        statusDiv.style.color = "#16a34a";
                        statusDiv.style.background = "#dcfce7";
                        statusDiv.style.borderColor = "#86efac";
                        statusDiv.innerHTML = '<i class="fas fa-check-circle"></i> Sidik Jari direkam! Silakan klik Buat Akun.';
                    }
                    if(typeof showToast === 'function') showToast("Sidik Jari terekam di Mesin!", "success");
                    window.tempFingerprintId = data.registered_id || 0;
                    if(btnDaftar) btnDaftar.style.display = 'none';
                    let btnBuat = document.getElementById('btn-buat-akun-pegawai');
                    if(btnBuat) btnBuat.style.display = 'block';
                    hardwareRef.update({
                        status: 'WAITING',
                        mode: 'SCAN'
                    }).catch(e => console.warn(e));
                    
                    unsubscribeIoT(); 
                } 
           
                else if (data && data.status === "FAILED") {
                    if(statusDiv) {
                        statusDiv.style.color = "#dc2626";
                        statusDiv.style.background = "#fee2e2";
                        statusDiv.style.borderColor = "#fca5a5";
                        statusDiv.innerHTML = '<i class="fas fa-times-circle"></i> Alat gagal membaca/Memori penuh. Coba lagi.';
                    }
                    if(btnDaftar) btnDaftar.disabled = false; 
                    
                    unsubscribeIoT();
                    setTimeout(() => { if(statusDiv) statusDiv.style.display = 'none'; }, 4000);
                }
            });
        }).catch(e => {
            console.error("Gagal mengirim perintah IoT ke Cloud:", e);
            if(statusDiv) statusDiv.style.display = 'none';
            if(btnDaftar) btnDaftar.disabled = false;
        });
    }
}
function eksekusiBuatAkun() {
    let username = document.getElementById('new-pegawai-user').value.trim();
    if(!username || window.tempFingerprintId === null) {
        return typeof showToast === 'function' ? showToast("Selesaikan rekam sidik jari terlebih dahulu!", "error") : alert("Error");
    }
    if(typeof tambahPegawaiBaru === 'function') {
        tambahPegawaiBaru(); 
        setTimeout(() => {
            let userIndex = daftarUser.findIndex(u => u.username === username);
            if (userIndex !== -1) {
                daftarUser[userIndex].fingerprint_id = window.tempFingerprintId;
                saveData(); 
                console.log("ID Fingerprint " + window.tempFingerprintId + " diikat ke " + username);
            }
            window.tempFingerprintId = null;
            document.getElementById('btn-buat-akun-pegawai').style.display = 'none';
            
            let btnDaftar = document.getElementById('btn-daftar-jari-pegawai');
            if(btnDaftar) {
                btnDaftar.style.display = 'block';
                btnDaftar.disabled = false;
            }
            
            let statusDiv = document.getElementById('status-enroll-sensor');
            if(statusDiv) statusDiv.style.display = 'none';
            
        }, 800);
    } else {
        console.error("Fungsi tambahPegawaiBaru() tidak ditemukan di sistem!");
    }
}
setTimeout(() => {
    if(typeof db !== 'undefined') {
        db.collection('absensi').onSnapshot(snap => {
            if (typeof dataAbsensi !== 'undefined') {
                dataAbsensi.length = 0; 
                snap.forEach(doc => {
                    dataAbsensi.push(doc.data());
                });
                if(typeof renderAbsensi === 'function') renderAbsensi();
            }
        });
    }
}, 3000);
function toggleStatusHari(statusPaksa = null) {
    let inputStatus = document.getElementById('absen-status-hari');
    let btnToggle = document.getElementById('btn-toggle-status');
    let statusSekarang = inputStatus.value;
    let statusBaru = statusPaksa ? statusPaksa : (statusSekarang === 'aktif' ? 'libur' : 'aktif');
    inputStatus.value = statusBaru;
    let formInputs = [
        'absen-jam-masuk', 'absen-toleransi', 
        'absen-jam-is-mulai', 'absen-jam-is-selesai', 'absen-jam-pulang'
    ];
    
    if (statusBaru === 'libur') {
        btnToggle.style.background = '#ef4444';
        btnToggle.innerHTML = 'LIBUR ';
        formInputs.forEach(id => {
            let el = document.getElementById(id);
            if(el) { 
                el.disabled = true; 
                el.style.opacity = '0.4'; 
                el.style.cursor = 'not-allowed';
            }
        });
    } else {
        btnToggle.style.background = '#16a34a';
        btnToggle.innerHTML = 'AKTIF ';
        formInputs.forEach(id => {
            let el = document.getElementById(id);
            if(el) { 
                el.disabled = false; 
                el.style.opacity = '1'; 
                el.style.cursor = 'text';
            }
        });
    }
}

function bukaModalPengaturanAbsen() {
    if (!isFirebaseReady) return showToast("Fitur ini membutuhkan koneksi Cloud!", "error");
    
    showLoading("Mengambil konfigurasi absen...");
    
    db.collection('pengaturan').doc('jam_kerja').get().then((doc) => {
        hideLoading();
        let statusAwal = "aktif";
        
        if (doc.exists) {
            let data = doc.data();
            statusAwal = data.status_hari || "aktif";
            document.getElementById('absen-jam-masuk').value = data.jam_masuk || "08:00";
            document.getElementById('absen-toleransi').value = data.toleransi || "15";
            document.getElementById('absen-jam-is-mulai').value = data.ist_mulai || "12:00";
            document.getElementById('absen-jam-is-selesai').value = data.ist_selesai || "13:00";
            document.getElementById('absen-jam-pulang').value = data.jam_pulang || "17:00";
        } else {
            document.getElementById('absen-jam-masuk').value = "08:00";
            document.getElementById('absen-toleransi').value = "15";
            document.getElementById('absen-jam-is-mulai').value = "12:00";
            document.getElementById('absen-jam-is-selesai').value = "13:00";
            document.getElementById('absen-jam-pulang').value = "17:00";
        }
        toggleStatusHari(statusAwal);
        
        let modal = document.getElementById('modal-pengaturan-absen');
        if(modal) { 
            modal.style.display = 'flex'; 
            requestAnimationFrame(() => modal.classList.add('show')); 
        }
    }).catch(e => {
        hideLoading();
        console.error("Gagal menarik pengaturan:", e);
        showToast("Gagal menarik data konfigurasi", "error");
    });
}

function simpanPengaturanAbsen() {
    if (!isFirebaseReady) return showToast("Koneksi terputus!", "error");
    
    let statusHari = document.getElementById('absen-status-hari').value;
    let jMasuk = document.getElementById('absen-jam-masuk').value;
    let toleransi = parseFloat(document.getElementById('absen-toleransi').value) || 0;
    let jIsMulai = document.getElementById('absen-jam-is-mulai').value;
    let jIsSelesai = document.getElementById('absen-jam-is-selesai').value;
    let jPulang = document.getElementById('absen-jam-pulang').value;
    if(statusHari === 'aktif' && (!jMasuk || !jIsMulai || !jIsSelesai || !jPulang)) {
        return showToast("Lengkapi semua format jam!", "error");
    }

    let payload = {
        status_hari: statusHari,
        jam_masuk: jMasuk,
        toleransi: toleransi,
        ist_mulai: jIsMulai,
        ist_selesai: jIsSelesai,
        jam_pulang: jPulang,
        last_updated: Date.now(),
        updated_by: (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.username : "Admin"
    };

    showLoading("Menyimpan konfigurasi...");
    
    db.collection('pengaturan').doc('jam_kerja').set(payload, { merge: true }).then(() => {
        hideLoading();
        tutupModal('modal-pengaturan-absen');
        showToast("Konfigurasi & Status Jam Kerja diperbarui!", "success");
        logActivity("UPDATE", "Memperbarui Master Konfigurasi Absensi");
    }).catch(e => {
        hideLoading();
        showToast("Gagal menyimpan ke Cloud", "error");
        console.error(e);
    });
}
window.persiapanHalamanUpah = async function(isManualRefresh = false) {
    if (isManualRefresh) {
        let iconRefresh = document.getElementById('icon-refresh-upah');
        if (iconRefresh) {
            iconRefresh.classList.add('fa-spin');
            setTimeout(() => iconRefresh.classList.remove('fa-spin'), 800); 
        }
    }

    let tglEl = document.getElementById('upah-tanggal');
    if (!tglEl.value) {
        tglEl.value = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
    }
    let targetDate = tglEl.value;
    
    let selectCabang = document.getElementById('upah-filter-cabang');
    if (selectCabang.options.length === 0 && typeof daftarCabang !== 'undefined') {
        selectCabang.innerHTML = `<option value="Semua">-- Semua Cabang --</option>`;
        daftarCabang.forEach(c => selectCabang.innerHTML += `<option value="${escapeHTML(c)}">${escapeHTML(c)}</option>`);
    }
    let filterCabang = selectCabang.value;

    document.getElementById('upah-hasil-kalkulasi').style.display = 'none';

    let totalAdonanHariIni = 0;
    if (typeof checklistHistory !== 'undefined') {
        checklistHistory.forEach(chk => {
            let matchCabang = (filterCabang === "Semua") || (chk.cabang === filterCabang);
            if (chk.tgl === targetDate && matchCabang) {
                totalAdonanHariIni += parseFloat(chk.qty) || 0;
            }
        });
    }
    document.getElementById('upah-total-loyang').value = totalAdonanHariIni;

    let config = {};
    if (typeof db !== 'undefined' && isFirebaseReady) {
        try {
            let doc = await db.collection('pengaturan').doc('jam_kerja').get();
            if (doc.exists) config = doc.data();
        } catch(e) {}
    }
    let mMasuk = config.jam_masuk || "08:00";
    let mIstMulai = config.ist_mulai || "12:00";
    let mIstSelesai = config.ist_selesai || "13:00";
    let mPulang = config.jam_pulang || "17:00";

    const toMins = (t) => { let [h,m] = t.split(':'); return parseInt(h)*60 + parseInt(m); };
    let stdHrs = (toMins(mPulang) - toMins(mMasuk) - (toMins(mIstSelesai) - toMins(mIstMulai))) / 60;
    document.getElementById('upah-jam-standar').value = stdHrs > 0 ? stdHrs : 8;

    let listPegawai = (typeof daftarUser !== 'undefined' ? daftarUser : []).filter(u => u.role === 'pegawai');
    if (filterCabang !== "Semua") listPegawai = listPegawai.filter(u => u.cabang === filterCabang);
    listPegawai.sort((a,b) => a.username.localeCompare(b.username));

    let container = document.getElementById('upah-list-pegawai');
    if (listPegawai.length === 0) {
        container.innerHTML = `<div style="text-align:center; padding:20px; font-size:12px; color:var(--text-muted); font-weight:700; border: 1px dashed var(--border); border-radius: 8px;">Tidak ada data pegawai.</div>`;
        return;
    }

    let htmlPegawai = '';
    listPegawai.forEach((p, idx) => {
        let userScans = dataAbsensi.filter(a => a.user === p.username && a.tgl === targetDate).map(a => a.jam_masuk);
        
        let wMasuk = null, wKembali = null, wPulang = null;
        userScans.sort().forEach(jam => {
            let m = toMins(jam);
            if (m < toMins(mIstMulai)) { if(!wMasuk) wMasuk = jam; }
            else if (m >= toMins(mIstMulai) && m < toMins(mPulang) - 60) { if(!wKembali) wKembali = jam; }
            else { wPulang = jam; }
        });

        let jamPagi = 0, jamSiang = 0;
        if (wMasuk) jamPagi = Math.max(0, (toMins(mIstMulai) - toMins(wMasuk)) / 60);
        if (wKembali && wPulang) jamSiang = Math.max(0, (toMins(wPulang) - toMins(wKembali)) / 60);
        
        let totalJam = Math.round(jamPagi + jamSiang);
        if (totalJam > stdHrs) totalJam = stdHrs;
        htmlPegawai += `
            <div style="background: #ffffff; border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px; display: flex; justify-content: space-between; align-items: center;">
                <div>
                    <div style="font-weight: 800; font-size: 13px; color: var(--primary);"><i class="fas fa-user" style="color: #94a3b8; margin-right: 6px;"></i>${escapeHTML(p.username)}</div>
                    <div style="display: flex; gap: 8px; font-size: 9px; font-weight: 700; color: var(--text-muted); margin-top: 6px;">
                        <span><i class="fas fa-sign-in-alt" style="color: ${wMasuk ? '#10b981' : '#ef4444'};"></i> ${wMasuk || '-'}</span>
                        <span><i class="fas fa-utensils" style="color: ${wKembali ? '#10b981' : '#f59e0b'};"></i> ${wKembali || '-'}</span>
                        <span><i class="fas fa-sign-out-alt" style="color: ${wPulang ? '#10b981' : '#ef4444'};"></i> ${wPulang || '-'}</span>
                    </div>
                </div>
                <div style="display: flex; align-items: center; border: 1px solid #cbd5e1; border-radius: 6px; overflow: hidden; height: 34px; width: 80px;">
                    <input type="number" id="upah-jam-pegawai-${idx}" class="no-spinner" value="${totalJam}" data-nama="${escapeHTML(p.username)}" data-cabang="${escapeHTML(p.cabang)}" style="width: 100%; border: none; text-align: center; font-weight: 800; font-size: 14px; color: var(--primary); outline: none;" onfocus="this.select()">
                    <span style="background: #f8fafc; padding: 0 6px; height: 100%; display: flex; align-items: center; font-size: 9px; font-weight: 800; color: #64748b; border-left: 1px solid #cbd5e1;">JAM</span>
                </div>
            </div>`;
    });
    container.innerHTML = htmlPegawai;
};

window.hitungUpahBagiHasil = function() {
    let totalLoyang = parseFloat(document.getElementById('upah-total-loyang').value) || 0;
    let jamStandar = parseFloat(document.getElementById('upah-jam-standar').value) || 8;
    let uangPerLoyang = parseFloat(document.getElementById('upah-nilai-loyang').value) || 1000;
    
    if (totalLoyang <= 0) return typeof showToast === 'function' ? showToast("Total loyang produksi 0!", "error") : alert("Loyang 0!");

    let listPegawaiDivs = document.querySelectorAll('input[id^="upah-jam-pegawai-"]');
    if (listPegawaiDivs.length === 0) return;

    let dataKerja = [];
    let totalJamAktual = 0;
    let jumlahPegawaiFull = 0;

    listPegawaiDivs.forEach(inputJam => {
        let jamAktual = parseFloat(inputJam.value) || 0;
        let pNama = inputJam.getAttribute('data-nama');
        let pCabang = inputJam.getAttribute('data-cabang');
        
        totalJamAktual += jamAktual;
        if (jamAktual >= jamStandar) jumlahPegawaiFull++;
        
        dataKerja.push({ nama: pNama, cabang: pCabang, jamAktual: jamAktual, upahDasar: 0, bonus: 0, total: 0 });
    });

    let totalJamIdeal = jamStandar * listPegawaiDivs.length;
    let totalUangHarian = totalLoyang * uangPerLoyang;
    let upahPerJam = totalUangHarian / totalJamIdeal;
    
    let sisaJam = totalJamIdeal - totalJamAktual;
    let bonusPerOrang = (sisaJam > 0 && jumlahPegawaiFull > 0) ? (sisaJam * upahPerJam) / jumlahPegawaiFull : 0;

    dataKerja.forEach(dk => {
        dk.upahDasar = dk.jamAktual * upahPerJam;
        if (dk.jamAktual >= jamStandar) dk.bonus = bonusPerOrang;
        dk.total = dk.upahDasar + dk.bonus;
    });
    let hasilHtml = `
        <div style="display: flex; justify-content: space-between; align-items: center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 12px; margin-bottom: 12px;">
            <div>
                <div style="font-size: 10px; font-weight: 800; color: var(--text-muted); text-transform: uppercase;">Total Upah Harian</div>
                <div style="font-size: 18px; font-weight: 900; color: var(--primary);">${typeof rp === 'function' ? rp(totalUangHarian) : "Rp " + Math.round(totalUangHarian)}</div>
            </div>
            <div style="text-align: right;">
                <div style="font-size: 10px; font-weight: 800; color: var(--text-muted); text-transform: uppercase;">Upah / Jam</div>
                <div style="font-size: 14px; font-weight: 900; color: var(--primary);">${typeof rp === 'function' ? rp(upahPerJam) : "Rp " + Math.round(upahPerJam)}</div>
            </div>
        </div>
        
        <div style="font-size: 11px; font-weight: 800; color: var(--text-muted); text-transform: uppercase; margin-bottom: 8px;">Rincian Pembagian</div>
        <div style="display: flex; flex-direction: column; gap: 8px; margin-bottom: 18px;">
    `;

    dataKerja.forEach(dk => {
        let textBonus = dk.bonus > 0 ? `<span style="color:#d97706; font-size:9px; font-weight: 700; background: #fef3c7; padding: 2px 4px; border-radius: 4px;">+Subsidi ${Math.round(dk.bonus).toLocaleString('id-ID')}</span>` : '';
        hasilHtml += `
            <div style="display: flex; justify-content: space-between; align-items: center; padding: 10px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 8px;">
                <div>
                    <div style="font-size: 13px; font-weight: 800; color: var(--primary);">${escapeHTML(dk.nama)}</div>
                    <div style="display: flex; align-items: center; gap: 6px; margin-top: 2px;">
                        <span style="font-size: 10px; font-weight: 700; color: var(--text-muted);">${dk.jamAktual} Jam</span>
                        ${textBonus}
                    </div>
                </div>
                <div style="font-size: 14px; font-weight: 900; color: var(--primary);">${typeof rp === 'function' ? rp(dk.total) : "Rp " + Math.round(dk.total)}</div>
            </div>
        `;
    });

    window.tempDataUpahFin = { total: totalUangHarian, cabang: document.getElementById('upah-filter-cabang').value, tgl: document.getElementById('upah-tanggal').value };

    hasilHtml += `
        </div>
        <button class="btn" style="width: 100%; height: 46px; border-radius: 10px; font-weight: 800; font-size: 13px; background: var(--primary); color: #fff; box-shadow: none; border: none;" onclick="simpanUpahKeKeuangan()">
            <i class="fas fa-save" style="margin-right: 6px;"></i> Simpan & Potong Kas
        </button>
    `;

    let hasilDiv = document.getElementById('upah-hasil-kalkulasi');
    hasilDiv.innerHTML = hasilHtml;
    hasilDiv.style.display = 'block';
    
    if(typeof showToast === 'function') showToast("Kalkulasi Selesai!", "success");
    scrollKeFormBaru('upah-hasil-kalkulasi');
};
window.simpanUpahKeKeuangan = function() {
    if (!window.tempDataUpahFin || isProcessingApp) return;
    
    let { total, cabang, tgl } = window.tempDataUpahFin;
    let userName = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.username : "System";
    let ketCabang = cabang === "Semua" ? "Seluruh Cabang" : `Cabang ${cabang}`;
    
    let isDuplicate = bukuKeuangan.some(bk => bk.kategori === "Beban Upah Gaji" && bk.tanggal === tgl && bk.keterangan.includes(ketCabang));
    if (isDuplicate) {
        if (!confirm(`Peringatan: Anda sudah pernah membagikan upah untuk ${ketCabang} pada tanggal ${tgl}. Lanjutkan pencatatan ganda?`)) return;
    }
    isProcessingApp = true;
    showLoading("Mengunci Transaksi & Memotong Kas...");

    let entryBeban = {
        id: "fin_upah_" + Date.now(),
        tanggal: tgl,
        cabang: cabang === "Semua" ? "Pusat Tasikmalaya" : cabang,
        jenis_transaksi: "Pengeluaran",
        kategori: "Beban Upah Gaji",
        akun: "Kas", 
        akun_tujuan: "",
        nominal: total,
        keterangan: "Pembagian Upah Harian Karyawan - " + ketCabang,
        user_input: userName,
        timestamp: Date.now()
    };

    if (typeof bukuKeuangan !== 'undefined') {
        bukuKeuangan.push(entryBeban);
        if (typeof saveData === 'function') saveData(); 
        
        try {
            if (typeof isFirebaseReady !== 'undefined' && isFirebaseReady && typeof db !== 'undefined') {
                db.collection('buku_keuangan').doc(entryBeban.id).set(entryBeban);
            }
        } catch(e) { console.warn("Firebase upah error: ", e); }
    }

    if (typeof logActivity === 'function') logActivity("INTEGRATION", "Pencatatan beban upah harian otomatis ke Buku Kas");
    if (typeof showToast === 'function') showToast(`Kas Tunai berhasil dipotong sebesar ${typeof rp==='function'?rp(total):total} untuk Upah!`, "success");
    
    window.tempDataUpahFin = null; 
    
    setTimeout(() => { 
        isProcessingApp = false; 
        hideLoading();
        goHome(); 
    }, 1500); 
};
