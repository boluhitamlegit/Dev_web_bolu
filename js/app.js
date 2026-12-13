
window.tutupModal = function(id) { 
    const modal = document.getElementById(id); 
    if(modal) {
        modal.classList.remove('show'); 
        setTimeout(() => modal.style.display = 'none', 300); 
    }
};

let daftarUser = [];
let daftarCabang = ["Pusat Tasikmalaya"];
let daftarToken = [];
let sesiAktif = null; 
let filterCabangOwnerAktif = "";
let isPdfLoaded = false;
let isModeEditHPP = false;
let isProcessingApp = false;

function loadScript(src) {
    return new Promise((resolve, reject) => {
        const script = document.createElement('script');
        script.src = src;
        script.onload = resolve;
        script.onerror = reject;
        document.head.appendChild(script);
    });
}


async function initPdfModules() {
    if (isPdfLoaded && typeof window.jspdf !== 'undefined') return true;
    
    showLoading("Mengunduh Pustaka PDF...");
    try {
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js");
        await loadScript("https://cdnjs.cloudflare.com/ajax/libs/jspdf-autotable/3.5.28/jspdf.plugin.autotable.min.js");
        isPdfLoaded = true;
        return true;
    } catch (error) {
        hideLoading();
        showToast("Gagal memuat pustaka PDF. Periksa koneksi internet.", "error");
        return false;
    }
}
function toggleMobileMenu() {
    const navMenu = document.getElementById('nav-menu-container');
    const overlay = document.getElementById('mobile-overlay');
    if(navMenu && overlay) {
        navMenu.classList.toggle('open');
        overlay.classList.toggle('open');
    }
}


function showLoading(msg = 'Memproses Data...') { 
    document.getElementById('loading-text').innerText = msg; 
    document.getElementById('loading-overlay').style.display = 'flex'; 
}

function hideLoading() { 
    document.getElementById('loading-overlay').style.display = 'none'; 
}

function blockAppKritis() {
    isSafeToSave = false;
    document.getElementById('loading-text').innerHTML = "KONEKSI TERPUTUS & CACHE KOSONG.<br><br>Sistem dikunci otomatis untuk mencegah database utama terhapus.<br><span style='font-size:13px; font-weight:normal;'>Mohon periksa internet Anda dan Refresh (F5).</span>";
    document.getElementById('loading-overlay').style.display = 'flex';
    const spinner = document.querySelector('.spinner');
    if(spinner) { spinner.style.borderColor = "var(--danger)"; spinner.style.borderTopColor = "transparent"; spinner.style.animation = "none"; }
}
function applyLoadedData() {
    try {
        if(document.getElementById('own-penjualan')) {
            document.getElementById('own-penjualan').value = ownerBeban.jual || 0; 
            document.getElementById('own-gas').value = ownerBeban.gas || 0;
            document.getElementById('own-upah').value = ownerBeban.upah || 0; 
            document.getElementById('own-retur').value = ownerBeban.retur || 0;
        }

        try { populateLogProduk(); } catch(e) {}
        try { if(typeof updateHPPFromLaporan === 'function') updateHPPFromLaporan(); } catch(e) {}
        try { if(typeof renderLaporanPenggunaan === 'function') renderLaporanPenggunaan(); } catch(e) {}
        try { if(typeof renderPesanan === 'function') renderPesanan(); } catch(e) {}
        try { if(typeof renderKas === 'function') renderKas(); } catch(e) {}
        try { if(typeof renderChecklistHistory === 'function') renderChecklistHistory(); } catch(e) {}
        try { renderPelangganList(); } catch(e) {}
        try { if(typeof renderPenjualan === 'function') renderPenjualan(); } catch(e) {}
        try { renderHomeMenu(); } catch(e) {}
        
    } catch (error) {
        console.error("Terjadi bentrokan data lama:", error);
    } finally {
        hideLoading(); monitorSyncStatus();
    }
}

function populateLogProduk() {
    let selectLog = document.getElementById('log-produk');
    let optionsHtml = '<option value="">-- Pilih Produk --</option>';
    produkBolu.forEach(p => { optionsHtml += `<option value="${p.nama}">${p.nama}</option>`; });
    if(selectLog) selectLog.innerHTML = optionsHtml;
    let selectChk = document.getElementById('chk-produk');
    if(selectChk) selectChk.innerHTML = optionsHtml;
    let today = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10); 
    if(document.getElementById('log-tanggal')) document.getElementById('log-tanggal').value = today;
    if(document.getElementById('chk-tanggal')) document.getElementById('chk-tanggal').value = today;
    
    if(typeof updateAutoNoAdonan === 'function') updateAutoNoAdonan(); 
    if(typeof renderHppInput === 'function') renderHppInput();
}

async function cetakLaporanHarianChecklist() {

    let tglEl = document.getElementById('chk-tanggal');
    let targetDate = tglEl && tglEl.value ? tglEl.value : (typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10));

    let targetCabang = "";
    let userRole = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.role : 'guest';
    if (userRole === 'owner') {
        let cbEl = document.getElementById('chk-cabang-owner');
        targetCabang = cbEl ? cbEl.value : "";
        if(targetCabang === 'semua') targetCabang = "";
    } else {
        targetCabang = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.cabang : "";
    }
    let harianChecklist = (typeof checklistHistory !== 'undefined' ? checklistHistory : []).filter(chk => {
        let matchTgl = chk.tgl === targetDate;
        let matchCabang = true;
        if (targetCabang !== "") matchCabang = (chk.cabang === targetCabang);
        return matchTgl && matchCabang;
    });

    if(harianChecklist.length === 0) return typeof showToast === 'function' ? showToast("Tidak ada data produksi untuk cabang & tanggal tersebut!", "error") : alert("Kosong");

    let ready = typeof initPdfModules === 'function' ? await initPdfModules() : true;
    if (!ready) return;

    if (typeof showLoading === 'function') showLoading('Menyiapkan Struk Kasir 58mm...');

    setTimeout(() => {
        const { jsPDF } = window.jspdf;

  
        let rekapBolu = {};
        harianChecklist.forEach(chk => {
            if(!rekapBolu[chk.prod]) rekapBolu[chk.prod] = 0;
            rekapBolu[chk.prod] += parseFloat(chk.qty) || 0;
        });

        let rekapBahan = {};
        harianChecklist.forEach(chk => {
            if(chk.items) {
                chk.items.forEach(it => {
                    let val = parseFloat(String(it.butuh || it.rawButuh || 0).replace(',', '.')) || 0;
                    let unit = (it.unit || "gram").toLowerCase();
                    let nama = it.nama;

                    if(!rekapBahan[nama]) rekapBahan[nama] = { val: 0, isWeight: false };
                    if (unit === 'kg' || unit === 'kilogram') {
                        rekapBahan[nama].val += (val * 1000);
                        rekapBahan[nama].isWeight = true;
                    } else if (unit === 'gram' || unit === 'g' || unit === 'gr') {
                        rekapBahan[nama].val += val;
                        rekapBahan[nama].isWeight = true;
                    } else {
                        rekapBahan[nama].val += val; 
                    }
                });
            }
        });
        let formattedBahan = [];
        Object.keys(rekapBahan).sort().forEach(nama => {
            let totalVal = rekapBahan[nama].val;
            let finalStr = "";
            const formatAngka = (num) => {
                return parseFloat(num.toFixed(2)).toString().replace('.', ',');
            };

            if (rekapBahan[nama].isWeight) {
                if (totalVal >= 1000) {
                    finalStr = formatAngka(totalVal / 1000) + " Kg";
                } else {
                    finalStr = formatAngka(totalVal) + " Gr";
                }
            } else {
                finalStr = formatAngka(totalVal) + " Pcs";
            }
            formattedBahan.push({ nama: nama, nilai: finalStr });
        });
        let barisAdonan = harianChecklist.length;
        let barisBolu = Object.keys(rekapBolu).length;
        let barisBahan = formattedBahan.length;
        let totalPanjang = 55 + (barisAdonan * 9) + (barisBolu * 5) + (barisBahan * 5) + 30;
        const doc = new jsPDF('p', 'mm', [58, totalPanjang]);
        let currentY = 10;
        doc.setFontSize(11); doc.setFont("helvetica", "bold");
        doc.text("REKAP HARIAN PRODUKSI", 29, currentY, {align: 'center'}); currentY += 5;
        doc.setFontSize(10); doc.text("BOLU SAKINAH", 29, currentY, {align: 'center'}); currentY += 7;
        
        doc.setFontSize(8.5); doc.setFont("helvetica", "normal");
        doc.text(`Tgl Prod: ${targetDate}`, 3, currentY); currentY += 4;
        let tglCetak = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
        doc.text(`Dicetak : ${tglCetak}`, 3, currentY); currentY += 4;
        let cbText = targetCabang || 'Semua Cabang';
        if(cbText.length > 25) cbText = cbText.substring(0, 25) + '..';
        doc.text(`Cabang  : ${cbText}`, 3, currentY); currentY += 4;

        doc.setLineWidth(0.4); doc.line(3, currentY, 55, currentY); currentY += 5;
        doc.setFontSize(9.5); doc.setFont("helvetica", "bold");
        doc.text("1. RINCIAN PER ADONAN", 3, currentY); currentY += 5;
        
        doc.setFontSize(8.5);
        if(harianChecklist.length === 0) {
            doc.setFont("helvetica", "italic"); doc.text("- Kosong", 5, currentY); currentY += 5;
        } else {
            harianChecklist.forEach(chk => {
                let jam = chk.waktu_generate ? chk.waktu_generate.split(' ')[1] || "" : "";
                doc.setFont("helvetica", "bold");
                doc.text(`${chk.no} | ${jam}`, 3, currentY); currentY += 4;
                doc.setFont("helvetica", "normal");
                let nProd = chk.prod || "Bolu";
                if(nProd.length > 22) nProd = nProd.substring(0, 22) + '..';
                doc.text(`  > ${nProd}`, 3, currentY);
                doc.text(`${chk.qty} Lyg`, 55, currentY, {align: 'right'});
                currentY += 5;
            });
        }

        doc.setLineWidth(0.2); doc.setLineDashPattern([1, 1], 0); doc.line(3, currentY, 55, currentY); currentY += 5; doc.setLineDashPattern([], 0);
        doc.setFontSize(9.5); doc.setFont("helvetica", "bold");
        doc.text("2. TOTAL PRODUKSI BOLU", 3, currentY); currentY += 5;

        doc.setFontSize(8.5); doc.setFont("helvetica", "normal");
        let keysBolu = Object.keys(rekapBolu);
        if(keysBolu.length === 0) {
            doc.setFont("helvetica", "italic"); doc.text("- Kosong", 5, currentY); currentY += 5;
        } else {
            keysBolu.forEach(k => {
                let nBolu = k; if(nBolu.length > 22) nBolu = nBolu.substring(0,22) + '..';
                doc.text(nBolu, 3, currentY);
                doc.text(`${rekapBolu[k]} Lyg`, 55, currentY, {align: 'right'});
                currentY += 5;
            });
        }

        doc.setLineWidth(0.2); doc.setLineDashPattern([1, 1], 0); doc.line(3, currentY, 55, currentY); currentY += 5; doc.setLineDashPattern([], 0);
        doc.setFontSize(9.5); doc.setFont("helvetica", "bold");
        doc.text("3. TOTAL GABUNGAN BAHAN", 3, currentY); currentY += 5;

        doc.setFontSize(8.5); doc.setFont("helvetica", "normal");
        if(formattedBahan.length === 0) {
            doc.setFont("helvetica", "italic"); doc.text("- Kosong", 5, currentY); currentY += 5;
        } else {
            formattedBahan.forEach(b => {
                let nBahan = b.nama; if(nBahan.length > 18) nBahan = nBahan.substring(0,18) + '..';
                doc.text(nBahan, 3, currentY);
                doc.setFont("helvetica", "bold");
                doc.text(b.nilai, 55, currentY, {align: 'right'});
                doc.setFont("helvetica", "normal");
                currentY += 5;
            });
        }

        currentY += 2;
        doc.setLineWidth(0.4); doc.line(3, currentY, 55, currentY); currentY += 5;

        doc.setFontSize(8); doc.setFont("helvetica", "italic");
        doc.text("Selesai Rekap Laporan Harian", 29, currentY, {align: 'center'});

        doc.save(`Rekap_Produksi_${targetDate}.pdf`);
        if (typeof hideLoading === 'function') hideLoading();
        if (typeof showToast === 'function') showToast("Struk Laporan Harian Diunduh!", "success");

    }, 800);
}

function showToast(msg, type='success') {
    const container = document.getElementById('toast-container');
    if(!container) return;
    
    container.style.zIndex = "999999"; 
    
    const toast = document.createElement('div'); 
    toast.className = `toast ${type}`; 
    toast.innerHTML = `<i class="fas ${type==='success'?'fa-check-circle':(type==='accent'?'fa-bell':'fa-exclamation-circle')}"></i> ${msg}`;
    container.appendChild(toast); 
    requestAnimationFrame(() => toast.classList.add('show'));
    setTimeout(() => { 
        toast.classList.remove('show'); 
        setTimeout(() => toast.remove(), 400); 
    }, 3000);
}

let deleteActionCallback = null;
function confirmDelete(message, callback) {
    let msgEl = document.getElementById('confirm-msg');
    if(msgEl) msgEl.innerText = message; 
    deleteActionCallback = callback;
    const modal = document.getElementById('confirm-modal'); 
    if(modal) { 
        modal.style.zIndex = "99999"; 
        modal.style.display = 'flex'; 
        requestAnimationFrame(()=> modal.classList.add('show')); 
    }
}
document.getElementById('btn-confirm-delete')?.addEventListener('click', () => {
    if(deleteActionCallback) deleteActionCallback(); 
    tutupModal('confirm-modal'); 
});

function validateNumInput(element) { 
    if(element.value === '' || isNaN(element.value)) { 
        element.value = 0; element.classList.add('invalid'); 
    } else { 
        element.classList.remove('invalid'); 
    } 
    return (typeof getVal === 'function') ? getVal(element.value) : parseFloat(element.value) || 0; 
}

function bukaActivityLog() {
    if(!isFirebaseReady) return showToast("Log aktivitas memerlukan koneksi Cloud", "error");
    
    showLoading("Mengunduh Log...");
    db.collection('bolu_sakinah_log').orderBy('timestamp', 'desc').limit(20).get().then(snap => {
        let html = '<ul style="list-style:none; padding:0; margin:0;">';
        if(snap.empty) {
            html += '<li style="text-align:center; color:var(--text-muted); padding: 30px 20px; font-weight: 600;"><i class="fas fa-folder-open" style="font-size: 30px; color: var(--border); margin-bottom: 15px; display: block;"></i>Belum ada data aktivitas.</li>';
        }
        
        snap.forEach(doc => {
            let d = doc.data(); 
            let docId = doc.id; 
            let time = d.timestamp ? new Date(d.timestamp.toDate()).toLocaleString('id-ID') : d.date;
            let bgColor = d.action === 'DELETE' ? 'var(--danger)' : (d.action === 'CREATE' ? 'var(--secondary)' : 'var(--primary)');
            let txtColor = d.action === 'CREATE' ? 'var(--primary)' : 'var(--surface)';
            if (d.action === 'INTEGRATION') txtColor = 'var(--secondary)'; 
            html += `
            <li style="padding: 15px 0; border-bottom: 1px dashed var(--border); display: flex; justify-content: space-between; align-items: center; gap: 15px;">
                <div style="flex: 1; line-height: 1.5;">
                    <strong style="color:${txtColor}; background:${bgColor}; padding:3px 8px; border-radius:6px; font-size:10px; letter-spacing:0.5px;">${d.action}</strong>
                    <span style="font-size: 13px; font-weight: 600; color: var(--primary); margin-left: 8px;">${escapeHTML(d.note || "")}</span>
                    <br>
                    <small style="color:var(--text-muted); display:inline-block; margin-top:6px; font-weight:700;"><i class="far fa-clock"></i> ${time}</small>
                </div>
                <button onclick="hapusLogAktivitas('${docId}')" style="background: #fee2e2; color: #ef4444; border: 1px solid #fca5a5; padding: 10px; border-radius: 8px; cursor: pointer; flex-shrink: 0; transition: 0.2s;" title="Hapus Log Ini">
                    <i class="fas fa-trash-alt"></i>
                </button>
            </li>`;
        }); 
        html += '</ul>';
        
        let logContent = document.getElementById('activity-log-content');
        if(logContent) logContent.innerHTML = html; 
        hideLoading();
        let modalLog = document.getElementById('activity-modal');
        if(modalLog) { modalLog.style.display = 'flex'; requestAnimationFrame(() => modalLog.classList.add('show')); }
    }).catch(e => { 
        hideLoading(); 
        showToast("Gagal memuat log", "error"); 
    });
}

function hapusLogAktivitas(docId) {
    confirmDelete("Hapus baris catatan aktivitas ini secara permanen?", () => {
        if(!isFirebaseReady) return showToast("Penghapusan memerlukan koneksi Cloud", "error");
        
        showLoading("Menghapus log...");
        db.collection('bolu_sakinah_log').doc(docId).delete().then(() => {
            bukaActivityLog(); 
            showToast("Log aktivitas berhasil dibersihkan!", "success");
        }).catch(e => {
            hideLoading();
            showToast("Gagal menghapus log dari server.", "error");
            console.error(e);
        });
    });
}

let pesananDebounceTimer;
function debouncedRenderPesanan() { clearTimeout(pesananDebounceTimer); pesananDebounceTimer = setTimeout(() => { if(typeof renderPesanan === 'function') renderPesanan(); }, 400); }

let checklistDebounceTimer;
function debouncedRenderChecklist() { clearTimeout(checklistDebounceTimer); checklistDebounceTimer = setTimeout(() => { if(typeof renderChecklistHistory === 'function') renderChecklistHistory(); }, 400); }

let bahanDebounceTimer;
function debouncedRenderListManageBahan() { clearTimeout(bahanDebounceTimer); bahanDebounceTimer = setTimeout(renderListManageBahan, 400); }

function bukaPage(pageId, element) { 
    document.querySelectorAll('.page-container').forEach(p => p.classList.remove('active')); 
    let pIdEl = document.getElementById(pageId);
    if(pIdEl) pIdEl.classList.add('active'); 
    document.querySelectorAll('.nav-item, .bottom-nav-item').forEach(nav => nav.classList.remove('active')); 
    
    if(element) element.classList.add('active'); 

    if (pageId === 'page-dashboard') {
        if (typeof renderLaporanLabaRugi === 'function') renderLaporanLabaRugi();
        if (typeof renderNeraca === 'function') renderNeraca();
    } else if (pageId === 'page-buku-keuangan') {
        if (typeof renderBukuKeuangan === 'function') renderBukuKeuangan();
    } else if (pageId === 'page-stok') {
        if (typeof renderListManageBahan === 'function') renderListManageBahan(); 
    } else if (pageId === 'page-penjualan') {
        if (typeof renderPenjualan === 'function') renderPenjualan(); 
    } else if (pageId === 'page-pesanan') {
        if (typeof renderPesanan === 'function') renderPesanan();
    } else if (pageId === 'page-checklist') {
        if (typeof renderChecklistHistory === 'function') renderChecklistHistory();
    }
    
    window.scrollTo(0, 0); 
}
window.onload = () => { 
    let waktuLokal = typeof getTanggalLokal === 'function' ? getTanggalLokal() : new Date().toISOString();
    let currentMonthStr = waktuLokal.slice(0,7); 
    let todayStrObj = waktuLokal.slice(0,10);
    
    if(document.getElementById('filter-bulan')) document.getElementById('filter-bulan').value = currentMonthStr; 
    if(document.getElementById('filter-date-pesanan')) document.getElementById('filter-date-pesanan').value = todayStrObj;
    if(document.getElementById('filter-date-penjualan')) document.getElementById('filter-date-penjualan').value = todayStrObj;
    if(document.getElementById('filter-date-checklist')) document.getElementById('filter-date-checklist').value = todayStrObj;
    if(document.getElementById('log-tanggal')) document.getElementById('log-tanggal').value = todayStrObj;
    if(document.getElementById('chk-tanggal')) document.getElementById('chk-tanggal').value = todayStrObj;

    document.querySelectorAll('input[type="number"]').forEach(input => {
        input.setAttribute('inputmode', 'numeric');
        input.setAttribute('pattern', '[0-9]*');
    });
    
    loadData(); 
    if(typeof setupActivityListeners === 'function') setupActivityListeners();
};

let deferredPrompt;
let newWorker;
let swRegistration;
let isAppInstalled = window.matchMedia('(display-mode: standalone)').matches || navigator.standalone;

function updatePwaUI() {
    const mainContainer = document.getElementById('pwa-manager-container');
    const installView = document.getElementById('pwa-install-view');
    const updateView = document.getElementById('pwa-update-view');
    const btnUpdate = document.getElementById('btn-check-update');
    const updateModal = document.getElementById('pwa-update-modal'); 

    if (mainContainer && installView && updateView) {
        mainContainer.style.display = 'block';

        if (!isAppInstalled && deferredPrompt) {
            installView.style.display = 'block';
            updateView.style.display = 'none';
        } else {
            installView.style.display = 'none';
            updateView.style.display = 'block';

            if (newWorker && newWorker.state === 'installed') {

                if (btnUpdate) {
                    btnUpdate.innerHTML = '<i class="fas fa-download"></i> Install Pembaruan';
                    btnUpdate.className = 'btn btn-primary';
                    btnUpdate.onclick = applyPwaUpdate;
                }
                if (updateModal) { 
                    if(typeof isiReleaseNotes === 'function') isiReleaseNotes();
                    updateModal.style.display = 'flex';
                    setTimeout(() => updateModal.classList.add('show'), 50);
                } 
            } else {
                if (btnUpdate) {
                    btnUpdate.innerHTML = '<i class="fas fa-search"></i> Periksa Pembaruan';
                    btnUpdate.className = 'btn btn-success';
                    btnUpdate.onclick = checkForPwaUpdate;
                }
            }
        }
    }
}

window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    updatePwaUI();
});

function installPWA() {
    if (!deferredPrompt) return showToast("Sistem tidak mendukung install.", "error");
    deferredPrompt.prompt();
    deferredPrompt.userChoice.then((choiceResult) => {
        if (choiceResult.outcome === 'accepted') showToast("Mengunduh aplikasi...", "success");
        deferredPrompt = null;
        updatePwaUI();
    });
}

window.addEventListener('appinstalled', (evt) => {
    isAppInstalled = true;
    deferredPrompt = null;
    updatePwaUI();
    showToast("Aplikasi berhasil dipasang di HP!", "success");
});

if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').then(reg => {
            swRegistration = reg;
            reg.update();

            if (reg.waiting) { newWorker = reg.waiting; updatePwaUI(); }
            
            reg.addEventListener('updatefound', () => {
                const installingWorker = reg.installing;
                installingWorker.addEventListener('statechange', () => {
                    if (installingWorker.state === 'installed' && navigator.serviceWorker.controller) {
                        newWorker = installingWorker;
                        updatePwaUI(); 
                    }
                });
            });
        }).catch(err => console.warn('PWA Gagal:', err));
    });

    let refreshing = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!refreshing) { window.location.reload(); refreshing = true; }
    });
}

function checkForPwaUpdate() {
    const btnUpdate = document.getElementById('btn-check-update');
    if(btnUpdate) {
        btnUpdate.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Memeriksa...';
        btnUpdate.disabled = true;
    }

    if (!navigator.onLine) {
        showToast("Koneksi internet terputus!", "error");
        if(btnUpdate) {
            btnUpdate.innerHTML = '<i class="fas fa-wifi"></i> Offline';
            setTimeout(() => { btnUpdate.disabled = false; updatePwaUI(); }, 2500);
        }
        return;
    }

    if ('serviceWorker' in navigator) {
        fetch('./sw.js', { cache: 'no-store' }).then(() => {
            return navigator.serviceWorker.register('./sw.js');
        }).then(reg => {
            swRegistration = reg;
            return reg.update(); 
        }).then(() => {
            setTimeout(() => { 
                if (newWorker && newWorker.state === 'installed') {
                    updatePwaUI();
                    showToast("Pembaruan ditemukan! Silakan install.", "success");
                } else {
                    if(btnUpdate) {
                        btnUpdate.innerHTML = '<i class="fas fa-check-circle"></i> Sudah Versi Terbaru';
                        btnUpdate.className = 'btn';
                        btnUpdate.style.cssText = 'width: 100%; height: 45px; font-size: 14px; background: var(--surface); color: var(--primary); border: 2px solid var(--border); box-shadow: none;';
                        
                        setTimeout(() => {
                            btnUpdate.disabled = false;
                            btnUpdate.style.cssText = 'width: 100%; height: 45px; font-size: 14px; box-shadow: 0 4px 15px rgba(185,255,102,0.4);';
                            updatePwaUI(); 
                        }, 3000);
                    }
                }
            }, 1500);
        }).catch((err) => {
            console.warn("Pengecekan update diblokir Android:", err);
            if(btnUpdate) {
                btnUpdate.innerHTML = '<i class="fas fa-exclamation-triangle"></i> Gagal Memeriksa';
                setTimeout(() => { btnUpdate.disabled = false; updatePwaUI(); }, 2000);
            }
        });
    } else {
        showToast("Mode Aplikasi tidak aktif", "error");
        if(btnUpdate) btnUpdate.disabled = false;
        updatePwaUI();
    }
}

function applyPwaUpdate() {
    const btnUpdate = document.getElementById('btn-check-update');
    const btnForceUpdate = document.getElementById('btn-force-update');
    
    if(btnUpdate) {
        btnUpdate.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Menginstall...';
        btnUpdate.disabled = true;
    }
    if(btnForceUpdate) {
        btnForceUpdate.innerHTML = '<i class="fas fa-spinner fa-spin"></i> Sedang Memperbarui...';
        btnForceUpdate.disabled = true;
    }
    
    if (newWorker) {
        newWorker.postMessage({ type: 'SKIP_WAITING' });
    }
    setTimeout(() => {
        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.getRegistrations().then(function(registrations) {
                for(let registration of registrations) {
                    registration.unregister();
                }
                window.location.replace(window.location.pathname + '?v=' + new Date().getTime());
            });
        } else {
            window.location.replace(window.location.pathname + '?v=' + new Date().getTime());
        }
    }, 1500);
}

function goHome() {
    if (!sesiAktif) return;
    let targetPage = sesiAktif.role === 'owner' ? 'page-home' : 'page-home';
    let targetBtn = null;
    document.querySelectorAll('.nav-item').forEach(btn => {
        if (btn.getAttribute('onclick') && btn.getAttribute('onclick').includes(targetPage)) {
            targetBtn = btn;
        }
    });
    bukaPage(targetPage, targetBtn);
}

async function isiReleaseNotes() {
    const ul = document.getElementById('release-notes-list');
    if (!ul) return;
    ul.innerHTML = '<li style="list-style: none; color: var(--text-muted);"><i class="fas fa-spinner fa-spin"></i> Mengecek catatan update terbaru...</li>';

    try {
        const respon = await fetch('./version.json?t=' + new Date().getTime());
        if (respon.ok) {
            const data = await respon.json();
            let htmlNotes = `<li style="color: var(--primary); font-weight: 900; list-style: none; margin-left: -20px; margin-bottom: 10px; border-bottom: 2px dashed var(--border); padding-bottom: 5px;">Update ${escapeHTML(data.versi || "")} (${escapeHTML(data.tanggal || "")})</li>`;
            if(data.fitur && Array.isArray(data.fitur)) {
                data.fitur.forEach(note => { htmlNotes += `<li style="margin-bottom: 6px;">${escapeHTML(note)}</li>`; });
            }
            ul.innerHTML = htmlNotes;
        } else {
            ul.innerHTML = '<li>Pembaruan sistem minor untuk stabilitas dan keamanan.</li>';
        }
    } catch (error) {
        ul.innerHTML = '<li>Pembaruan sistem minor untuk performa. (Gagal memuat catatan detail)</li>';
    }
}

function scrollKeFormBaru(idContainer) {
    setTimeout(() => {
        const container = document.getElementById(idContainer);
        if (container && container.firstElementChild) {
            container.firstElementChild.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }, 100);
}

const offlineBanner = document.createElement('div');
offlineBanner.id = 'offline-banner';
offlineBanner.innerHTML = '<i class="fas fa-wifi" style="text-decoration: line-through; margin-right: 8px;"></i> Tidak ada koneksi internet. Mode offline aktif.';
offlineBanner.style.display = 'none'; 
document.body.appendChild(offlineBanner);

window.addEventListener('online', () => {
    offlineBanner.classList.remove('show');
    setTimeout(() => offlineBanner.style.display = 'none', 300);
    document.body.classList.remove('is-offline');
    showToast("Internet kembali terhubung. Sinkronisasi berjalan...", "success");
});

window.addEventListener('offline', () => {
    offlineBanner.style.display = 'block';
    setTimeout(() => offlineBanner.classList.add('show'), 50);
    document.body.classList.add('is-offline');
});

if (!navigator.onLine) {
    offlineBanner.style.display = 'block';
    setTimeout(() => offlineBanner.classList.add('show'), 50);
    document.body.classList.add('is-offline');
}

window.renderHomeMenu = function() {
    if(!sesiAktif) return;
    
    let uTxt = document.getElementById("home-user-text");
    let cTxt = document.getElementById("home-cabang-text");
    if(uTxt) uTxt.innerText = sesiAktif.username;
    if(cTxt) cTxt.innerText = sesiAktif.cabang;
    if (typeof updateHeroWidget === 'function') updateHeroWidget();
    let omsetCard = document.getElementById("omset-global-card");
    if(omsetCard) {
        if(sesiAktif.role === 'owner') {
            omsetCard.style.display = 'flex'; 
        } else {
            omsetCard.style.display = 'none'; 
        }
    }
    
    let e = document.getElementById("home-grid-menu");
    if(!e) return;
    e.innerHTML = "";
    let a = [
        { id: 'page-absensi', name: 'Absensi Harian', icon: 'fa-fingerprint', bg: '#bae6fd', ownerOnly: false }, 
        { id: 'page-penjualan', name: 'Kasir Penjualan', icon: 'fa-cash-register', bg: '#b9ff66', ownerOnly: false },
        { id: 'page-stok', name: 'Pemantauan Stok', icon: 'fa-boxes', bg: '#fef08a', ownerOnly: false }, 
        { id: 'page-pesanan', name: 'Rekap Pesanan', icon: 'fa-clipboard-list', bg: '#e0f2fe', ownerOnly: false },
        { id: 'page-checklist', name: 'Checklist Bahan', icon: 'fa-clipboard-check', bg: '#f3e8ff', ownerOnly: false },
        { id: 'page-upah', name: 'Bagi Hasil Upah', icon: 'fa-coins', bg: '#fef3c7', ownerOnly: true },
        { id: 'page-hpp', name: 'Pembelian Bahan', icon: 'fa-shopping-cart', bg: '#ffedd5', ownerOnly: true },
        { id: 'page-buku-keuangan', name: 'Buku Keuangan', icon: 'fa-wallet', bg: '#fee2e2', ownerOnly: true },
        { id: 'page-dashboard', name: 'Dashboard Laba', icon: 'fa-chart-pie', bg: '#ccfbf1', ownerOnly: true },
        { id: 'page-pengaturan', name: 'Database Master', icon: 'fa-tools', bg: '#f1f5f9', ownerOnly: true }
    ];
    
    a.forEach(item => {
        if(item.ownerOnly && sesiAktif.role !== "owner") return;
        let actionClick = `bukaPage('${item.id}', null)`;
        if (item.id === 'page-absensi') {
            actionClick = `bukaPage('page-absensi', null); if(typeof renderAbsensi === 'function') renderAbsensi();`;
        } else if (item.id === 'page-upah') {
            actionClick = `bukaPage('page-upah', null); persiapanHalamanUpah();`;
        }
        
        e.innerHTML += `
            <div class="accurate-menu-btn" onclick="${actionClick}">
                <div class="icon-wrapper" style="background: ${item.bg}; color: var(--primary);">
                    <i class="fas ${item.icon}"></i>
                </div>
                <span>${item.name}</span>
            </div>`;
    });
};

window.updateHeroWidget = function() {
    if (!sesiAktif) return;
    let todayStr = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
    let userRole = sesiAktif.role || 'guest';
    let userCabang = sesiAktif.cabang || "Pusat Tasikmalaya";

    let widgetPesanan = 0;
    let widgetAdonan = 0;
    let rekapPesananHariIni = {};
    if (typeof pesanan !== 'undefined') {
        pesanan.forEach(p => {
            let matchCabang = (userRole === 'owner') ? true : (p.cabang === userCabang);
            if (p.tgl === todayStr && matchCabang) {
                widgetPesanan++; 
                if (p.items && Array.isArray(p.items)) {
                    p.items.forEach(item => {
                        let namaProd = item.name || "Bolu Lainnya";
                        let shortName = namaProd.replace(/Bolu\s/i, "B. ");

                        let qty = parseFloat(item.qty) || 0;
                        let unit = item.unit || "Pak";
                        let pcsPerLoyang = 12; 
                        
                        if (typeof produkBolu !== 'undefined') {
                            let pObj = produkBolu.find(x => x.nama === namaProd);
                            if (pObj && pObj.rPcs) pcsPerLoyang = parseFloat(pObj.rPcs) || 12;
                        }
                        
                        let lygAmount = 0;
                        if (unit === 'Lyg') lygAmount = qty;
                        else if (unit === 'Pak') lygAmount = (qty * 6) / pcsPerLoyang;
                        else if (unit === 'Ksk') lygAmount = (qty * 30) / pcsPerLoyang;
                        else if (unit === 'Pcs') lygAmount = qty / pcsPerLoyang;
                        
                        if (!rekapPesananHariIni[shortName]) rekapPesananHariIni[shortName] = 0;
                        rekapPesananHariIni[shortName] += lygAmount;
                    });
                }
            }
        });
    }
    if (typeof checklistHistory !== 'undefined') {
        checklistHistory.forEach(chk => {
            let matchCabang = (userRole === 'owner') ? true : (chk.cabang === userCabang);
            if (chk.tgl === todayStr && matchCabang) {
                widgetAdonan += parseFloat(chk.qty) || 0;
            }
        });
    }
    let htmlRincian = "";
    let keys = Object.keys(rekapPesananHariIni);
    if (keys.length === 0) {
        htmlRincian = `<div style="font-size:10px; color:rgba(255,255,255,0.6); font-weight:600; text-align:center; padding-top:8px;">Belum ada pesanan.</div>`;
    } else {
        keys.forEach(k => {
            let val = rekapPesananHariIni[k];
            let formattedVal = (val % 1 !== 0) ? val.toFixed(1) : val; 
            htmlRincian += `
                <div style="display:flex; justify-content:space-between; border-bottom:1px dashed rgba(255,255,255,0.15); padding-bottom:3px; margin-bottom:3px; align-items:center;">
                    <span style="font-size:10px; white-space:nowrap; overflow:hidden; text-overflow:ellipsis; max-width:65%; font-weight:600;">${escapeHTML(k)}</span>
                    <span style="font-size:9px; font-weight:900; color:var(--secondary); background:rgba(0,0,0,0.25); padding:1.5px 5px; border-radius:4px;">${formattedVal} Lyg</span>
                </div>`;
        });
    }
    let widgetHero = document.getElementById('hero-summary-cards');
    if (!widgetHero) return;
    
    widgetHero.innerHTML = `
        <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 10px 12px; border-radius: 12px; display: flex; flex-direction: column; backdrop-filter: blur(5px);">
            <div style="font-size: 8.5px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 5px; letter-spacing: 0.5px;"><i class="fas fa-list-ul"></i> Rincian Pesanan Hari Ini</div>
            <div style="color: white; max-height: 48px; overflow-y: auto; padding-right: 4px; scrollbar-width: thin;">
                ${htmlRincian}
            </div>
        </div>
        <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 10px 12px; border-radius: 12px; display: flex; flex-direction: column; justify-content: center; backdrop-filter: blur(5px);">
            <div style="font-size: 8.5px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 2px; letter-spacing: 0.5px;">Antrean Nota</div>
            <div style="font-size: 15px; font-weight: 900; color: white;">${widgetPesanan} <span style="font-size: 9px; font-weight: 600; color: rgba(255,255,255,0.6);">Pemesan</span></div>
        </div>
        <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 10px 12px; border-radius: 12px; display: flex; flex-direction: column; justify-content: center; backdrop-filter: blur(5px);">
            <div style="font-size: 8.5px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 2px; letter-spacing: 0.5px;">Adonan Dibuat</div>
            <div style="font-size: 15px; font-weight: 900; color: white;">${widgetAdonan} <span style="font-size: 9px; font-weight: 600; color: rgba(255,255,255,0.6);">Loyang</span></div>
        </div>
    `;
}
setInterval(() => {
    let clockEl = document.getElementById('hero-clock');
    let dateEl = document.getElementById('hero-date');
    if(clockEl && dateEl && clockEl.offsetParent !== null) {
        let now = new Date();
        clockEl.innerText = now.toLocaleTimeString('id-ID', {hour12: false});
        dateEl.innerText = now.toLocaleDateString('id-ID', {weekday: 'long', day: 'numeric', month: 'long'});
    }
}, 1000);

function toggleHistoryChecklist() {
    const area = document.getElementById('area-history-checklist');
    const icon = document.getElementById('icon-toggle-history');
    
    if (area.style.display === 'none' || area.style.display === '') {
        area.style.display = 'block';
        icon.style.transform = 'rotate(180deg)';
        if(typeof renderChecklistHistory === 'function') renderChecklistHistory();
    } else {
        area.style.display = 'none';
        icon.style.transform = 'rotate(0deg)';
    }
}

function toggleHistoryHPP() {
    const area = document.getElementById('area-history-hpp');
    const icon = document.getElementById('icon-toggle-hpp');
    
    if (area.style.display === 'none' || area.style.display === '') {
        area.style.display = 'block';
        icon.style.transform = 'rotate(180deg)';
        if(typeof renderLaporanPenggunaan === 'function') renderLaporanPenggunaan();
    } else {
        area.style.display = 'none';
        icon.style.transform = 'rotate(0deg)';
    }
}
/* === GLOBAL AUTO-WRAPPER CUSTOM DROPDOWN (TEMA BOLU SAKINAH) === */
(function initGlobalCustomDropdown() {
    function syncCustomSelect(select) {
        const wrapper = select._bsWrapper;
        if (!wrapper) return;

        // Ikuti visibilitas select asli jika disembunyikan oleh JS
        wrapper.style.display = (select.style.display === 'none') ? 'none' : '';

        const triggerText = wrapper.querySelector('.bs-dropdown-trigger span');
        const menu = wrapper.querySelector('.bs-dropdown-menu');
        const selectedOpt = select.options[select.selectedIndex];

        if (triggerText) {
            triggerText.textContent = selectedOpt ? selectedOpt.textContent.trim() : '-- Pilih --';
        }

        if (menu) {
            menu.innerHTML = '';
            Array.from(select.options).forEach((opt) => {
                const item = document.createElement('div');
                item.className = 'bs-dropdown-item'
                    + (opt.selected ? ' selected' : '')
                    + (opt.disabled ? ' disabled' : '');
                item.textContent = opt.textContent.trim();
                item.addEventListener('click', (e) => {
                    e.stopPropagation();
                    if (opt.disabled) return;
                    select.value = opt.value;
                    wrapper.classList.remove('open');
                    select.dispatchEvent(new Event('change', { bubbles: true }));
                    syncCustomSelect(select);
                });
                menu.appendChild(item);
            });
        }
    }

    function upgradeSelectElement(select) {
        if (!select || select.dataset.bsUpgraded === '1' || select.classList.contains('no-custom-dropdown')) return;
        select.dataset.bsUpgraded = '1';

        const wrapper = document.createElement('div');
        wrapper.className = 'bs-dropdown bs-dropdown-auto';
        if (select.style.marginBottom) wrapper.style.marginBottom = select.style.marginBottom;
        if (select.style.flex) wrapper.style.flex = select.style.flex;
        if (select.style.width && select.style.width !== '100%') wrapper.style.width = select.style.width;

        wrapper.innerHTML = `
            <div class="bs-dropdown-trigger">
                <span>-- Pilih --</span>
                <i class="fas fa-chevron-down"></i>
            </div>
            <div class="bs-dropdown-menu"></div>
        `;

        const trigger = wrapper.querySelector('.bs-dropdown-trigger');
        const origPadLeft = parseFloat(window.getComputedStyle(select).paddingLeft) || 0;
        const hasLeftIcon = select.parentNode && Array.from(select.parentNode.children).some(
            el => el !== select && el.tagName === 'I' && window.getComputedStyle(el).position === 'absolute'
        );
        if (origPadLeft > 16) {
            trigger.style.paddingLeft = origPadLeft + 'px';
        } else if (hasLeftIcon) {
            trigger.style.paddingLeft = '38px';
        }

        trigger.addEventListener('click', (e) => {
            e.stopPropagation();
            if (select.disabled) return;
            const isOpen = wrapper.classList.contains('open');
            document.querySelectorAll('.bs-dropdown.open').forEach(d => d.classList.remove('open'));
            if (!isOpen) {
                syncCustomSelect(select);
                wrapper.classList.add('open');
            }
        });

        select.classList.add('bs-select-hidden');
        select.parentNode.insertBefore(wrapper, select.nextSibling);
        select._bsWrapper = wrapper;

        syncCustomSelect(select);

        select.addEventListener('change', () => syncCustomSelect(select));

        // Pantau jika daftar <option> diisi ulang secara dinamis oleh JS
        const optObserver = new MutationObserver(() => syncCustomSelect(select));
        optObserver.observe(select, { childList: true, subtree: true, attributes: true, attributeFilter: ['style', 'disabled'] });
    }

    function scanAllSelects() {
        document.querySelectorAll('select:not([data-bs-upgraded="1"])').forEach(upgradeSelectElement);
    }

    // Sinkron otomatis jika JS mengubah nilai lewat el.value = "..."
    const valDesc = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value');
    if (valDesc && valDesc.set) {
        Object.defineProperty(HTMLSelectElement.prototype, 'value', {
            get() { return valDesc.get.call(this); },
            set(v) {
                valDesc.set.call(this, v);
                if (this._bsWrapper) syncCustomSelect(this);
            }
        });
    }

    // Pantau halaman/modal baru yang dirender dinamis (hemat RAM dengan rAF)
    let scanScheduled = false;
    const domObserver = new MutationObserver(() => {
        if (scanScheduled) return;
        scanScheduled = true;
        requestAnimationFrame(() => {
            scanScheduled = false;
            scanAllSelects();
        });
    });

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', () => {
            scanAllSelects();
            domObserver.observe(document.body, { childList: true, subtree: true });
        });
    } else {
        scanAllSelects();
        domObserver.observe(document.body, { childList: true, subtree: true });
    }
})();
