
function loadData() {
    if(!isFirebaseReady) { 
        if (localStorage.getItem(STORAGE_KEY)) { isSafeToSave = true; fallbackLoadLocal(); } 
        else { blockAppKritis(); }
        return; 
    }
    showLoading('Menyiapkan Sistem (Sinkronisasi Cloud)...');
    const BATAS_WAKTU_MS = 60 * 24 * 60 * 60 * 1000;
    const cutoffTimestamp = Date.now() - BATAS_WAKTU_MS;

    Promise.all([
        db.collection('bolu_sakinah').doc('produksi').get(),
        db.collection('bolu_sakinah').doc('kas').get(),
        db.collection('bolu_sakinah').doc('laba').get(),
        db.collection('bolu_sakinah').doc('auth_data').get(),
        db.collection('pesanan').where('timestamp', '>=', cutoffTimestamp).get(),
        db.collection('kas').get(), 
        db.collection('penjualan').where('timestamp', '>=', cutoffTimestamp).get() 
    ]).then(([prodDoc, oldKasDoc, labDoc, authDoc, pesananSnap, kasSnap, penjualanSnap]) => {
        isSafeToSave = true; 
        let hasData = false;
        
        if(prodDoc.exists) { 
            let d = prodDoc.data(); 
            if(d.produkBolu) produkBolu = d.produkBolu; 
            if(d.bahanBaku) bahanBaku = d.bahanBaku; 
            if(d.laporanPenggunaan) laporanPenggunaan = d.laporanPenggunaan; 
            if(d.checklistHistory) checklistHistory = d.checklistHistory; 
            if(d.pelanggan) pelanggan = d.pelanggan;
            hasData = true; 
        }
        if(labDoc.exists) { let d = labDoc.data(); if(d.ownerBeban) ownerBeban = d.ownerBeban; hasData=true; }
        if(authDoc.exists) {
            let d = authDoc.data();
            if(d.daftarUser) daftarUser = d.daftarUser;
            if(d.daftarCabang) daftarCabang = d.daftarCabang;
            if(d.daftarToken) daftarToken = d.daftarToken;
        }

        let oldPesanan = prodDoc.exists ? prodDoc.data().pesanan : null;
        if (pesananSnap.empty && oldPesanan && oldPesanan.length > 0) {
            pesanan = oldPesanan; hasData = true; setTimeout(saveData, 3000); 
        } else {
            pesanan = [];
            pesananSnap.forEach(doc => { let pData = doc.data(); pesanan.push(pData); lastPesananHash[pData.id] = JSON.stringify(pData); });
            if(pesanan.length > 0) hasData = true;
        }

        let oldKas = oldKasDoc.exists ? oldKasDoc.data().kas : null;
        if (kasSnap.empty && oldKas && oldKas.length > 0) {
            kas = oldKas; hasData = true; setTimeout(saveData, 3000); 
        } else {
            kas = [];
            kasSnap.forEach(doc => { let kData = doc.data(); kas.push(kData); lastKasHash[kData.id] = JSON.stringify(kData); });
            if(kas.length > 0) hasData = true;
        }

        penjualan = [];
        if(penjualanSnap && !penjualanSnap.empty) {
            penjualanSnap.forEach(doc => { let jData = doc.data(); penjualan.push(jData); lastPenjualanHash[jData.id] = JSON.stringify(jData); });
        }

        if(!hasData) saveData();
        applyLoadedData();
        cekSesiLogin(); 
        hideLoading();
        mulaiSinkronisasiRealtime();
        
    }).catch(e => {
        console.error("Gagal sinkronisasi data dari Cloud:", e); 
        if (localStorage.getItem(STORAGE_KEY)) {
            isSafeToSave = true;
            fallbackLoadLocal(); 
            hideLoading(); 
            showToast("Gagal koneksi ke server. Mode Offline Aktif.", "error");
        } else {
            blockAppKritis(); 
        }
    });
}
window.tutupModal = function(id) { 
        const modal = document.getElementById(id); 
        if(modal) {
            modal.classList.remove('show'); 
            setTimeout(() => modal.style.display = 'none', 300); 
        }
    };

    function tutupWelcomeModal() {
        const modal = document.getElementById('welcome-modal');
        if(modal) { modal.classList.remove('show'); setTimeout(() => modal.style.display = 'none', 300); }
    }
    let daftarUser = [];
    let daftarCabang = ["Pusat Tasikmalaya"];
    let daftarToken = [];
    let sesiAktif = null; 
    let filterCabangOwnerAktif = "";
    let isPdfLoaded = false;
    let isModeEditHPP = false;
    let cashChartInstance = null;
    let lockTimer;
    const IDLE_TIMEOUT_MS = 30 * 60 * 1000; 

    function loadScript(src) {
        return new Promise((resolve, reject) => {
            const script = document.createElement('script');
            script.src = src;
            script.onload = resolve;
            script.onerror = reject;
            document.head.appendChild(script);
        });
    }

    function updateBahanUnitLabel() {
        const jenisSatuan = document.getElementById('new-b-satuan').value;
        const labelBaru = (jenisSatuan === 'kg') ? 'kg/adonan' : 'pcs/adonan';
        
        const unitSpans = document.querySelectorAll('#form-bahan-dinamis .input-unit');
        unitSpans.forEach(span => {
            span.innerText = labelBaru;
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

    function renderPelangganList() {
        const tbody = document.getElementById('list-pelanggan-db-body');
        const datalist = document.getElementById('customer-list-datalist');
        if(!tbody || !datalist) return;

        let tbodyHtml = '';
        let datalistHtml = '';
        [...pelanggan].sort((a,b) => (a.nama || "").localeCompare(b.nama || "")).forEach((c) => {
            let catColor = c.kategori === 'Agen' ? '#ef4444' : (c.kategori === 'Sub-Agen' ? '#8b5cf6' : (c.kategori === 'Toko' ? '#f59e0b' : '#3b82f6'));
            tbodyHtml += `
                <tr>
                    <td style="padding:10px; font-weight:800;">${escapeHTML(c.nama)}</td>
                    <td style="padding:10px;"><span style="background: ${catColor}15; color: ${catColor}; padding: 4px 8px; border-radius: 6px; font-size: 11px; font-weight: 800; border: 1px solid ${catColor}40;">${escapeHTML(c.kategori || 'Konsumen')}</span></td>
                    <td style="padding:10px;">${escapeHTML(c.alamat || '-')}</td>
                    <td style="padding:10px; text-align:center;">
                        <button class="btn-danger" style="padding:5px 8px; font-size:10px;" onclick="hapusPelangganDariDB('${c.id}')">
                            <i class="fas fa-trash"></i>
                        </button>
                    </td>
                </tr>`;
            datalistHtml += `<option value="${escapeHTML(c.nama)}">${escapeHTML(c.alamat)}</option>`;
        });
        
        tbody.innerHTML = tbodyHtml;
        datalist.innerHTML = datalistHtml;
    }

    function tambahPelangganKeDB() {
        let n = document.getElementById('db-cust-nama').value.trim();
        let k = document.getElementById('db-cust-kategori').value;
        let a = document.getElementById('db-cust-alamat').value.trim();
        
        if(!n) return showToast("Nama pelanggan tidak boleh kosong!", "error");
        if(pelanggan.some(p => p.nama.toLowerCase() === n.toLowerCase())) return showToast("Nama sudah ada di database!", "error");

        pelanggan.push({ id: "cust_" + Date.now(), nama: n, kategori: k, alamat: a });
        document.getElementById('db-cust-nama').value = '';
        document.getElementById('db-cust-alamat').value = '';
        
        saveData();
        renderPelangganList();
        showToast("Pelanggan " + k + " berhasil disimpan!");
    }

    function hapusPelangganDariDB(idTarget) {
        confirmDelete("Hapus pelanggan ini dari database?", () => {
            let idxAsli = pelanggan.findIndex(p => p.id === idTarget);
            
            if (idxAsli !== -1) {
                pelanggan.splice(idxAsli, 1);
                saveData();
                renderPelangganList();
            }
        });
    }
    function toggleMobileMenu() {
        const navMenu = document.getElementById('nav-menu-container');
        const overlay = document.getElementById('mobile-overlay');
        
        if(navMenu && overlay) {
            navMenu.classList.toggle('open');
            overlay.classList.toggle('open');
        }
    }
    function saveToLocal() {
        
        let safePesanan = pesanan.slice(0, 150);     
        let safePenjualan = penjualan.slice(0, 150); 
        let safeKas = kas.slice(-200);             
        let safeLaporan = laporanPenggunaan.slice(-100); 
        let safeChecklist = checklistHistory.slice(-100);
        let safeTransaksiKas = transaksiKas.slice(-300);
        let safeBukuKeuangan = bukuKeuangan.slice(-300);

        localStorage.setItem(STORAGE_KEY, JSON.stringify({ 
            produkBolu, 
            bahanBaku, 
            pesanan: safePesanan, 
            kas: safeKas, 
            ownerBeban, 
            laporanPenggunaan: safeLaporan, 
            checklistHistory: safeChecklist,
            daftarUser, 
            daftarCabang, 
            daftarToken, 
            pelanggan, 
            penjualan: safePenjualan,
            bukuKeuangan: safeBukuKeuangan
        })); 
    }

    function logActivity(action, note) {
        if(!isFirebaseReady) return;
        db.collection('bolu_sakinah_log').add({ action, note, timestamp: firebase.firestore.FieldValue.serverTimestamp(), user: "System", date: new Date().toISOString() }).catch(e => console.warn(e));
    }

    let saveTimeout;
    function saveData() {
        if (!isSafeToSave) {
            console.warn("DANGER: Blokir penyimpanan aktif karena data lokal rusak.");
            return; 
        }

        setTimeout(() => { saveToLocal(); }, 0);
        
        if(!isFirebaseReady) return;
        if (!navigator.onLine) {
            let indicator = document.getElementById('sync-indicator');
            if(indicator) { indicator.style.color = "var(--danger)"; indicator.title = "Offline (Tersimpan Lokal)"; }
        }
        
        clearTimeout(saveTimeout);
        saveTimeout = setTimeout(() => {
            const dataToSave = cleanData({ produkBolu, bahanBaku, laporanPenggunaan, checklistHistory, pelanggan });
            db.collection('bolu_sakinah').doc('produksi').set(dataToSave, { merge: true });
            
            db.collection('bolu_sakinah').doc('laba').set({ ownerBeban: ownerBeban }, { merge: true });
            db.collection('bolu_sakinah').doc('auth_data').set({ daftarUser: daftarUser, daftarCabang: daftarCabang, daftarToken: daftarToken }, { merge: true });

            let cleanedPesanan = cleanData({ pesanan: pesanan }).pesanan;
            cleanedPesanan.forEach(p => {
                let currentString = JSON.stringify(p);
                if(lastPesananHash[p.id] !== currentString) { db.collection('pesanan').doc(p.id).set(p, { merge: true }); lastPesananHash[p.id] = currentString; }
            });

            let cleanedKas = cleanData({ kas: kas }).kas;
            cleanedKas.forEach(k => {
                let currentString = JSON.stringify(k);
                if(lastKasHash[k.id] !== currentString) { db.collection('kas').doc(k.id).set(k, { merge: true }); lastKasHash[k.id] = currentString; }
            });

            let cleanedPenjualan = cleanData({ penjualan: penjualan }).penjualan;
            cleanedPenjualan.forEach(j => {
                let currentString = JSON.stringify(j);
                if(lastPenjualanHash[j.id] !== currentString) { db.collection('penjualan').doc(j.id).set(j, { merge: true }); lastPenjualanHash[j.id] = currentString; }
            });
          // SINKRONISASI BUKU KEUANGAN TERPADU
            let cleanedBukuKeuangan = cleanData({ bukuKeuangan: bukuKeuangan }).bukuKeuangan;
            cleanedBukuKeuangan.forEach(bk => {
                let currentString = JSON.stringify(bk);
                if(lastBukuKeuanganHash[bk.id] !== currentString) { 
                    db.collection('buku_keuangan').doc(bk.id).set(bk, { merge: true }); 
                    lastBukuKeuanganHash[bk.id] = currentString; 
                }
            });
        }, 2000); 
    }

        let lastVisible = null; 
        const LIMIT_DATA = 20;      

        async function loadDataPaginated(collectionName, isInitial = true) {
            if (!isFirebaseReady) return [];
            if (isInitial) lastVisible = null;

            let query = db.collection(collectionName)
                        .orderBy('timestamp', 'desc')
                        .limit(LIMIT_DATA);

            if (lastVisible) {
                query = query.startAfter(lastVisible);
            }

            try {
                const snapshot = await query.get();
                if (snapshot.docs.length > 0) {
                    lastVisible = snapshot.docs[snapshot.docs.length - 1];
                    return snapshot.docs.map(doc => doc.data());
                }
                return [];
            } catch (e) {
                console.warn("Gagal menarik data pagination:", e);
                return [];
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

    function fallbackLoadLocal() {
        const saved = localStorage.getItem(STORAGE_KEY);
        if(saved) {
            try { 
                const parsed = JSON.parse(saved); 
                if(parsed.produkBolu) produkBolu = parsed.produkBolu; 
                if(parsed.bahanBaku) bahanBaku = parsed.bahanBaku; 
                if(parsed.pesanan) pesanan = parsed.pesanan; 
                if(parsed.kas) kas = parsed.kas; 
                if(parsed.ownerBeban) ownerBeban = parsed.ownerBeban;
                if(parsed.laporanPenggunaan) laporanPenggunaan = parsed.laporanPenggunaan;
                if(parsed.checklistHistory) checklistHistory = parsed.checklistHistory;
                if(parsed.daftarUser) daftarUser = parsed.daftarUser;
                if(parsed.daftarCabang) daftarCabang = parsed.daftarCabang;
                if(parsed.daftarToken) daftarToken = parsed.daftarToken;
                if(parsed.pelanggan) pelanggan = parsed.pelanggan;
                if(parsed.penjualan) penjualan = parsed.penjualan;
                if(parsed.bukuKeuangan) bukuKeuangan = parsed.bukuKeuangan;
            } catch(e) { console.error("Data load error", e); }
        } else {
            let todayStr = new Date().toISOString().slice(0,10);
            kas = [ { id: "kas_"+Date.now(), t: todayStr, k: "Saldo Awal Sistem", kas:0, bnk:0, bol:0, sis:0, sel:0, timestamp: Date.now() } ];
        }
        applyLoadedData();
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
            try { updateHPPFromLaporan(); } catch(e) {}
            try { renderLaporanPenggunaan(); } catch(e) {}
            try { renderPesanan(); } catch(e) {}
            try { renderKas(); } catch(e) {}
            try { renderChecklistHistory(); } catch(e) {}
            try { renderPelangganList(); } catch(e) {}
            try { renderPenjualan(); } catch(e) {}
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
        let today = getTanggalLokal().slice(0,10); 
        if(document.getElementById('log-tanggal')) document.getElementById('log-tanggal').value = today;
        if(document.getElementById('chk-tanggal')) document.getElementById('chk-tanggal').value = today;
        
        updateAutoNoAdonan(); 
        renderHppInput();
    }
    
    
    

    


    
       
    function toggleFilterChecklist() {
        const area = document.getElementById('area-filter-checklist');
        const areaHistory = document.getElementById('area-history-checklist');
        const btn = event.currentTarget;
        const icon = document.getElementById('icon-toggle-history');
        
        if (area.style.display === 'none' || area.style.display === '') {
            area.style.display = 'block';
            areaHistory.style.display = 'block'; 
            icon.style.transform = 'rotate(180deg)';
            btn.innerHTML = '<i class="fas fa-times"></i> <span class="hide-mobile">Tutup Filter</span>';
            btn.classList.add('btn-danger');
            btn.classList.remove('btn-primary');
            renderChecklistHistory();
        } else {
            area.style.display = 'none';
            btn.innerHTML = '<i class="fas fa-filter"></i> <span class="hide-mobile">Laporan Harian</span>';
            btn.classList.remove('btn-danger');
            btn.classList.add('btn-primary');
        }
    }

    
    

    async function cetakLaporanHarianChecklist() {
        let targetDate = document.getElementById('filter-date-checklist').value;
        if(!targetDate) return showToast("Pilih tanggal laporan terlebih dahulu!", "error");

        let harianChecklist = checklistHistory.filter(chk => chk.tgl === targetDate);
        if(harianChecklist.length === 0) return showToast("Tidak ada data checklist produksi pada tanggal tersebut!", "error");

        let ready = await initPdfModules();
        if (!ready) return;

        showLoading('Menghitung Rekap & Menyiapkan Struk Laporan...');
        setTimeout(() => {
            const { jsPDF } = window.jspdf;

            
            let rekapBolu = {};
            harianChecklist.forEach(chk => {
                if(!rekapBolu[chk.prod]) rekapBolu[chk.prod] = 0;
                rekapBolu[chk.prod] += parseFloat(chk.qty) || 0;
            });

            let rekapBahan = {};
            harianChecklist.forEach(chk => {
                chk.items.forEach(item => {
                    let key = item.nama;
                    if(!rekapBahan[key]) rekapBahan[key] = { qty: 0, unit: item.unit };
                    let qtyVal = parseFloat(item.butuh.toString().replace(',', '.')); 
                    rekapBahan[key].qty += qtyVal;
                });
            });

            let barisAdonan = harianChecklist.length;
            let barisBolu = Object.keys(rekapBolu).length;
            let barisBahan = Object.keys(rekapBahan).length;
         
            let totalPanjang = 65 + (barisAdonan * 10) + (barisBolu * 6) + (barisBahan * 6);
            
            const doc = new jsPDF('p', 'mm', [58, totalPanjang]);

         
            doc.setFontSize(12); doc.setFont("helvetica", "bold");
            doc.text("REKAP PRODUKSI HARIAN", 29, 10, {align: 'center'});
            doc.setFontSize(11); doc.text("BOLU SAKINAH", 29, 15, {align: 'center'});
            
            doc.setFont("helvetica", "normal"); doc.setFontSize(9.5);
            doc.text(`Tgl Cetak: ${new Date().toLocaleString('id-ID')}`, 3, 24);
            doc.text(`Tgl Prod : ${targetDate}`, 3, 29);
            
            let currentY = 33;
            doc.setLineWidth(0.4);
            doc.line(3, currentY, 55, currentY); 
            
            currentY += 5;
            doc.setFont("helvetica", "bold"); doc.setFontSize(10);
            doc.text("1. RINCIAN ADONAN", 3, currentY);
            doc.setFont("helvetica", "normal"); doc.setFontSize(9);
            
            harianChecklist.forEach((chk, i) => {
                currentY += 5;
                let jam = chk.waktu_generate ? chk.waktu_generate.split(' ')[1] : '--:--';
                doc.setFont("helvetica", "bold");
                doc.text(`${jam} | ${chk.no} (${chk.petugas})`, 3, currentY);
                
                currentY += 4.5;
                doc.setFont("helvetica", "normal");
                let namaBolu = chk.prod;
                if(namaBolu.length > 18) namaBolu = namaBolu.substring(0, 18) + '..'; 
                doc.text(`  > ${namaBolu}`, 3, currentY);
                doc.text(`${chk.qty} Lyg`, 55, currentY, {align: 'right'});
            });

            currentY += 4;
            doc.setLineWidth(0.2);
            doc.line(3, currentY, 55, currentY);

            currentY += 5;
            doc.setFont("helvetica", "bold"); doc.setFontSize(10);
            doc.text("2. TOTAL PRODUKSI BOLU", 3, currentY);
            doc.setFont("helvetica", "normal"); doc.setFontSize(9);

            Object.keys(rekapBolu).forEach(k => {
                currentY += 5.5;
                let namaBolu = k;
                if(namaBolu.length > 18) namaBolu = namaBolu.substring(0, 18) + '..';
                doc.text(namaBolu, 3, currentY);
                doc.text(`${rekapBolu[k]} Lyg`, 55, currentY, {align: 'right'});
            });

            currentY += 4;
            doc.line(3, currentY, 55, currentY);

        
            currentY += 5;
            doc.setFont("helvetica", "bold"); doc.setFontSize(10);
            doc.text("3. TOTAL GABUNGAN BAHAN", 3, currentY);
            doc.setFont("helvetica", "normal"); doc.setFontSize(9);

            Object.keys(rekapBahan).forEach(k => {
                currentY += 5.5;
                let b = rekapBahan[k];
                let qtyStr = (b.unit === 'kg') ? b.qty.toFixed(3).replace('.', ',') : Math.round(b.qty);
                
                let namaBahan = k;
                if(namaBahan.length > 16) namaBahan = namaBahan.substring(0, 16) + '..';
                
                doc.text(namaBahan, 3, currentY);
                doc.text(`${qtyStr} ${b.unit}`, 55, currentY, {align: 'right'});
            });

            currentY += 5;
            doc.setLineWidth(0.4);
            doc.line(3, currentY, 55, currentY);
            currentY += 4;
            doc.setFont("helvetica", "italic"); doc.setFontSize(8.5);
            doc.text("Selesai Rekap Laporan Harian", 29, currentY, {align: 'center'});

            doc.save(`Laporan_Checklist_Harian_${targetDate}.pdf`);
            hideLoading(); showToast('Laporan Struk Berhasil Diunduh!', 'success');
        }, 1000);
    }
    
    

    


    function showToast(msg, type='success') {
        const container = document.getElementById('toast-container');
        const toast = document.createElement('div'); toast.className = `toast ${type}`; toast.innerHTML = `<i class="fas ${type==='success'?'fa-check-circle':(type==='accent'?'fa-bell':'fa-exclamation-circle')}"></i> ${msg}`;
        container.appendChild(toast); requestAnimationFrame(() => toast.classList.add('show'));
        setTimeout(() => { toast.classList.remove('show'); setTimeout(() => toast.remove(), 400); }, 3000);
    }

    let deleteActionCallback = null;
    function confirmDelete(message, callback) {
        document.getElementById('confirm-msg').innerText = message; deleteActionCallback = callback;
        const modal = document.getElementById('confirm-modal'); modal.style.display = 'flex'; requestAnimationFrame(()=> modal.classList.add('show'));
    }
    document.getElementById('btn-confirm-delete').addEventListener('click', () => {
        if(deleteActionCallback) deleteActionCallback(); 
        tutupModal('confirm-modal'); 
        showToast('Data berhasil dihapus', 'success'); 
    });

    function validateNumInput(element) { if(element.value === '' || isNaN(element.value)) { element.value = 0; element.classList.add('invalid'); } else { element.classList.remove('invalid'); } return getVal(element.value); }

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
                        <span style="font-size: 13px; font-weight: 600; color: var(--primary); margin-left: 8px;">${d.note}</span>
                        <br>
                        <small style="color:var(--text-muted); display:inline-block; margin-top:6px; font-weight:700;"><i class="far fa-clock"></i> ${time}</small>
                    </div>
                    <button onclick="hapusLogAktivitas('${docId}')" style="background: #fee2e2; color: #ef4444; border: 1px solid #fca5a5; padding: 10px; border-radius: 8px; cursor: pointer; flex-shrink: 0; transition: 0.2s;" title="Hapus Log Ini">
                        <i class="fas fa-trash-alt"></i>
                    </button>
                </li>`;
            }); 
            html += '</ul>';
            
            document.getElementById('activity-log-content').innerHTML = html; 
            hideLoading();
            document.getElementById('activity-modal').style.display = 'flex'; 
            requestAnimationFrame(() => document.getElementById('activity-modal').classList.add('show'));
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

        

    


    function toggleModeHPP() {
        isModeEditHPP = !isModeEditHPP;
        let btn = document.getElementById('btn-toggle-hpp');
        if(isModeEditHPP) {
            btn.innerHTML = '<i class="fas fa-edit"></i> Mode Edit Aktif';
            btn.style.background = 'var(--secondary)';
            btn.style.borderColor = 'var(--primary)';
            showToast("Mode Edit HPP Dibuka", "accent");
        } else {
            btn.innerHTML = '<i class="fas fa-lock"></i> Mode Fix Aktif';
            btn.style.background = 'var(--surface)';
            btn.style.borderColor = 'var(--primary)';
            showToast("Mode Fix HPP Terkunci", "success");
        }
        initTabelHPP(); 
    }


    function bukaModalManajemenResep() {
        let selectBolu = document.getElementById('select-edit-bolu');
        selectBolu.innerHTML = '<option value="">-- Pilih Bolu --</option>';
        produkBolu.forEach(p => {
            selectBolu.innerHTML += `<option value="${p.id}">${p.nama}</option>`;
        });
        
        document.getElementById('area-edit-resep').style.display = 'none';
        document.getElementById('manajemen-resep-modal').style.display = 'flex';
        requestAnimationFrame(() => document.getElementById('manajemen-resep-modal').classList.add('show'));
    }

    function loadDataResepBolu() {
        let boluId = document.getElementById('select-edit-bolu').value;
        let areaResep = document.getElementById('area-edit-resep');
        if(!boluId) { areaResep.style.display = 'none'; return; }

        let p = produkBolu.find(x => x.id === boluId);
        if(!p) return;
        document.getElementById('edit-r-loyang').value = p.rAdonan;
        document.getElementById('edit-r-pcs').value = p.rPcs;
        document.getElementById('edit-r-hkons').value = p.hKonsumen || 0;
        document.getElementById('edit-r-htoko').value = p.hToko || 0;
        document.getElementById('edit-r-hsubagen').value = p.hSubAgen || 0;
        document.getElementById('edit-r-hagen').value = p.hAgen || 0;
        
        const container = document.getElementById('form-edit-resep-dinamis');
        container.innerHTML = '';
        bahanBaku.forEach(b => {
            let nilaiSekarang = b.resep[p.id] || 0;
            let satuanResep = b.isKg ? "gram" : "pcs";
            container.innerHTML += `
                <div class="form-group">
                    <label>${b.nama}</label>
                    <div class="input-group full-width">
                        <input type="number" id="edit-bahan-${b.id}" value="${nilaiSekarang}" class="has-unit text-right" style="padding-right: 90px;">
                        <span class="input-unit">${satuanResep}</span>
                    </div>
                </div>`;
        });
        areaResep.style.display = 'block';
    }

    function simpanPerubahanResep() {
        let boluId = document.getElementById('select-edit-bolu').value;
        let pIndex = produkBolu.findIndex(x => x.id === boluId);
        if(pIndex === -1) return showToast("Pilih bolu terlebih dahulu!", "error");

        produkBolu[pIndex].rAdonan = parseFloat(document.getElementById('edit-r-loyang').value) || 1;
        produkBolu[pIndex].rPcs = parseFloat(document.getElementById('edit-r-pcs').value) || 1;
        produkBolu[pIndex].hKonsumen = parseFloat(document.getElementById('edit-r-hkons').value) || 0;
        produkBolu[pIndex].hToko = parseFloat(document.getElementById('edit-r-htoko').value) || 0;
        produkBolu[pIndex].hSubAgen = parseFloat(document.getElementById('edit-r-hsubagen').value) || 0; 
        produkBolu[pIndex].hAgen = parseFloat(document.getElementById('edit-r-hagen').value) || 0;
        
        bahanBaku.forEach(b => {
            let val = parseFloat(document.getElementById(`edit-bahan-${b.id}`).value) || 0;
            b.resep[boluId] = val;
        });

        tutupModal('manajemen-resep-modal');
        calcHPP(); saveData();
        logActivity("UPDATE", `Mengubah resep & takaran untuk ${produkBolu[pIndex].nama}`);
        showToast("Resep & takaran berhasil diperbarui!", "success");
    }

    let filterPelangganTimer;
    function filterPelanggan(inputEl, realIdx, type) {
        clearTimeout(filterPelangganTimer);

        filterPelangganTimer = setTimeout(() => {
            let val = (inputEl.value || "").toLowerCase();
            if (type === 'pesanan') pesanan[realIdx].n = inputEl.value; 
            if (type === 'penjualan') penjualan[realIdx].n = inputEl.value; 
            
            let listEl = document.getElementById(`list-pelanggan-${type}-${realIdx}`);
            if(!listEl) return;
            
            listEl.innerHTML = '';
            let matches = val === '' ? [...pelanggan] : pelanggan.filter(c => (c.nama || "").toLowerCase().includes(val));
            matches.sort((a, b) => (a.nama || "").localeCompare(b.nama || ""));
            
            if(matches.length > 0) {
                matches.forEach(c => {
                    let li = document.createElement('li');
                    let catBadge = c.kategori ? `[${c.kategori}]` : `[Konsumen]`;
                    li.innerHTML = `<strong><i class="fas fa-user-circle" style="color:var(--secondary); margin-right:5px;"></i> ${escapeHTML(c.nama)} <span style="font-size:11px; color:var(--text-muted); font-weight:600; margin-left:4px;">${catBadge}</span></strong> <small><i class="fas fa-map-marker-alt" style="margin-right:5px;"></i> ${escapeHTML(c.alamat || 'Tidak ada alamat')}</small>`;
                    
                    li.onmousedown = function(e) { 
                        e.preventDefault(); 
                        inputEl.value = c.nama; 
                        pilihPelanggan(realIdx, c.nama, c.alamat, c.kategori || 'Konsumen', type);
                        listEl.style.display = 'none';
                    };
                    listEl.appendChild(li);
                });
                listEl.style.display = 'block';
            } else if (val !== '') {
                listEl.innerHTML = `<li style="text-align:center; color:var(--danger);"><small>Pelanggan Baru (Belum ada di DB)</small></li>`;
                listEl.style.display = 'block';
            } else {
                listEl.style.display = 'none';
            }
            saveData();
        }, 100); 
    }
    function pilihPelanggan(realIdx, nama, alamat, kategori, type) {
        if (type === 'pesanan') {
            pesanan[realIdx].n = nama;
            pesanan[realIdx].al = alamat; 
            renderPesanan(); 
        } else if (type === 'penjualan') {
            penjualan[realIdx].n = nama;
            
            if(penjualan[realIdx].items) {
                penjualan[realIdx].items.forEach(item => {
                    item.tier = kategori;
                    let pObj = produkBolu.find(x => x.nama === item.prodNama);
                    if(pObj) {
                        item.harga = kategori === 'Agen' ? (pObj.hAgen||0) : (kategori === 'Sub-Agen' ? (pObj.hSubAgen||0) : (kategori === 'Toko' ? (pObj.hToko||0) : (pObj.hKonsumen||0)));
                    }
                });
            }
            recalcPenjualan(realIdx);
        }
        saveData();
    }

    function updateDailySummary() {
        let today = getTanggalLokal().slice(0,10);
        document.getElementById('daily-date').innerText = new Date().toLocaleDateString('id-ID', {day:'numeric', month:'long', year:'numeric'});
        
        let todayKas = kas.filter(k => k.t === today);
        let kasMasuk = 0, pengeluaran = 0;
        todayKas.forEach(k => {
            if (k.kas > 0) kasMasuk += k.kas; if (k.bnk > 0) kasMasuk += k.bnk;
            if (k.kas < 0) pengeluaran += Math.abs(k.kas); if (k.bnk < 0) pengeluaran += Math.abs(k.bnk);
        });

        let beban = ownerBeban.upah + ownerBeban.gas + ownerBeban.retur;
        let labaKotor = ownerBeban.jual - totalBelanjaGlobal - beban;

        document.getElementById('daily-kas').innerText = rp(kasMasuk); document.getElementById('daily-out').innerText = rp(pengeluaran);
        let elDLaba = document.getElementById('daily-laba');
        elDLaba.innerText = rp(labaKotor);
        elDLaba.style.color = labaKotor < 0 ? 'var(--danger)' : 'var(--primary)';
    }

    function syncLabaToKas() {
        let today = getTanggalLokal().slice(0,10);
        let beban = ownerBeban.upah + ownerBeban.gas + ownerBeban.retur;
        let labaKotor = ownerBeban.jual - totalBelanjaGlobal - beban;

        let exists = kas.find(k => k.t === today && k.k === "Laba Sistem Harian");
        if(exists) return showToast("Laba hari ini sudah ada di Kas!", "error");

        kas.push({ id: "kas_" + Date.now(), t: today, k: "Laba Sistem Harian", kas: labaKotor, bnk: 0, bol: 0, sis: 0, sel: 0, timestamp: Date.now() });
        renderKas(); saveData(); showToast("Integrasi Laba ke Kas Sukses", "success"); logActivity("INTEGRATION", "Sinkronisasi laba kotor hari ini ke Buku Kas");
    }

    function checkSyncStatus() {
        let today = getTanggalLokal().slice(0,10);
        let exists = kas.find(k => k.t === today && k.k === "Laba Sistem Harian");
        const btn = document.getElementById('btn-sync-laba');
        if (!btn) return;
        if(exists) { btn.disabled = true; btn.innerHTML = '<i class="fas fa-check-circle"></i> Sudah di Kas Hari Ini'; btn.classList.add('btn-gold'); btn.classList.remove('btn-primary');} 
        else { btn.disabled = false; btn.innerHTML = '<i class="fas fa-exchange-alt"></i> Pindahkan ke Kas'; btn.classList.add('btn-primary'); btn.classList.remove('btn-gold');}
    }

    let kasDebounceTimer;
    function debouncedRenderKas() { clearTimeout(kasDebounceTimer); kasDebounceTimer = setTimeout(renderKas, 400); }

    let pesananDebounceTimer;
    function debouncedRenderPesanan() { clearTimeout(pesananDebounceTimer); pesananDebounceTimer = setTimeout(renderPesanan, 400); }

    let checklistDebounceTimer;
    function debouncedRenderChecklist() { clearTimeout(checklistDebounceTimer); checklistDebounceTimer = setTimeout(renderChecklistHistory, 400); }

    let bahanDebounceTimer;
    function debouncedRenderListManageBahan() { clearTimeout(bahanDebounceTimer); bahanDebounceTimer = setTimeout(renderListManageBahan, 400); }
    function clearMonth() { document.getElementById('filter-bulan').value = ''; }
    function resetDateRange() { document.getElementById('filter-start').value = ''; document.getElementById('filter-end').value = ''; }
    

    
    
    function tambahKas() {
        let fMonth = document.getElementById('filter-bulan').value || new Date().toISOString().slice(0,7);
        let newDate = (fMonth === new Date().toISOString().slice(0,7)) ? new Date().toISOString().slice(0,10) : fMonth + "-01";
        kas.push({id: "kas_"+Date.now(), t: newDate, k:"", kas:0, bnk:0, bol:0, sis:0, sel:0, timestamp: Date.now()}); 
         renderKas(); saveData(); showToast('Baris kas baru ditambahkan'); logActivity("CREATE", "Menambah baris transaksi kas manual");
    }
    
    function monitorSyncStatus() {
        if (!isFirebaseReady) return;
        db.collection('bolu_sakinah').doc('produksi').onSnapshot({ includeMetadataChanges: true }, (doc) => {
            const indicator = document.getElementById('sync-indicator');
            if (!indicator) return;
            
            if (doc.metadata.hasPendingWrites) {
                indicator.style.color = "var(--danger)";
                indicator.title = "Data Menunggu Jaringan...";
            } else {
                indicator.style.color = "var(--success)";
                indicator.title = "Aman Tersinkron ke Cloud";
            }
        });
    }
  
    let unsubscribePesanan = null;
    let unsubscribeKas = null;

function mulaiSinkronisasiRealtime() {
        if (!isFirebaseReady) return;
        const BATAS_WAKTU_MS = 60 * 24 * 60 * 60 * 1000;
        const cutoffTimestamp = Date.now() - BATAS_WAKTU_MS;
        unsubscribePesanan = db.collection('pesanan')
            .where('timestamp', '>=', cutoffTimestamp)
            .onSnapshot((snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    let data = change.doc.data();
                    if (change.type === "added" || change.type === "modified") {
                        let index = pesanan.findIndex(p => p.id === data.id);
                        if (index !== -1) pesanan[index] = data; else pesanan.push(data);
                    }
                    if (change.type === "removed") pesanan = pesanan.filter(p => p.id !== data.id);
                });
                renderPesanan();
            });
        db.collection('penjualan')
            .where('timestamp', '>=', cutoffTimestamp)
            .onSnapshot((snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    let data = change.doc.data();
                    if (change.type === "added" || change.type === "modified") {
                        let index = penjualan.findIndex(j => j.id === data.id);
                        if (index !== -1) penjualan[index] = data; else penjualan.push(data);
                    }
                    if (change.type === "removed") penjualan = penjualan.filter(j => j.id !== data.id);
                });
                renderPenjualan();
            });
        unsubscribeKas = db.collection('kas').onSnapshot((snapshot) => {
            snapshot.docChanges().forEach((change) => {
                let data = change.doc.data();
                if (change.type === "added" || change.type === "modified") {
                    let index = kas.findIndex(k => k.id === data.id);
                    if (index !== -1) kas[index] = data; else kas.push(data);
                }
                if (change.type === "removed") kas = kas.filter(k => k.id !== data.id);
            });
            renderKas();
        });
      // REAL-TIME LISTENER BUKU KEUANGAN
        db.collection('buku_keuangan')
            .where('timestamp', '>=', cutoffTimestamp)
            .onSnapshot((snapshot) => {
                snapshot.docChanges().forEach((change) => {
                    let data = change.doc.data();
                    if (change.type === "added" || change.type === "modified") {
                        let index = bukuKeuangan.findIndex(bk => bk.id === data.id);
                        if (index !== -1) bukuKeuangan[index] = data; else bukuKeuangan.push(data);
                    }
                    if (change.type === "removed") bukuKeuangan = bukuKeuangan.filter(bk => bk.id !== data.id);
                });
                if (typeof renderBukuKeuangan === 'function') renderBukuKeuangan();
            });
    }
    function bukaModalProduk() { 
        const container = document.getElementById('form-resep-dinamis'); 
        container.innerHTML = ''; 
        bahanBaku.forEach(b => {
                        let butuh = 0;
                        butuh = b.isKg ? ((rasioAdonan * (b.resep[p.id] || 0)) / 1000) : (rasioAdonan * (b.resep[p.id] || 0));

                        if (butuh > 0) {
                            if (!akumulasiBahan[b.id]) {
                                akumulasiBahan[b.id] = { 
                                    nama: b.nama, harga: b.harga, butuh: 0, 
                                    tersedia: getVal(b.sedia), unit: b.isKg ? 'kg' : 'pcs' 
                                };
                            }
                            akumulasiBahan[b.id].butuh += butuh;
                        }
                    });
        document.getElementById('produk-modal').style.display = 'flex'; 
        requestAnimationFrame(() => document.getElementById('produk-modal').classList.add('show')); 
    }
    function simpanPerubahanResep() {
        let boluId = document.getElementById('select-edit-bolu').value;
        let pIndex = produkBolu.findIndex(x => x.id === boluId);
        if(pIndex === -1) return showToast("Pilih bolu terlebih dahulu!", "error");

        produkBolu[pIndex].rAdonan = parseFloat(document.getElementById('edit-r-loyang').value) || 1;
        produkBolu[pIndex].rPcs = parseFloat(document.getElementById('edit-r-pcs').value) || 1;
        produkBolu[pIndex].hKonsumen = parseFloat(document.getElementById('edit-r-hkons').value) || 0;
        produkBolu[pIndex].hToko = parseFloat(document.getElementById('edit-r-htoko').value) || 0;
        produkBolu[pIndex].hSubAgen = parseFloat(document.getElementById('edit-r-hsubagen').value) || 0; 
        produkBolu[pIndex].hAgen = parseFloat(document.getElementById('edit-r-hagen').value) || 0;
        
        bahanBaku.forEach(b => {
            let val = parseFloat(document.getElementById(`edit-bahan-${b.id}`).value) || 0;
            b.resep[boluId] = val;
        });

        tutupModal('manajemen-resep-modal');
        calcHPP(); saveData();
        logActivity("UPDATE", `Mengubah resep & takaran untuk ${produkBolu[pIndex].nama}`);
        showToast("Resep & takaran berhasil diperbarui!", "success");
    }
    
    function bukaModalBahan() { 
        const container = document.getElementById('form-bahan-dinamis'); 
        container.innerHTML = ''; 
        const jenisSatuan = document.getElementById('new-b-satuan').value;
        const labelAwal = (jenisSatuan === 'kg') ? 'kg/adonan' : 'pcs/adonan';

        produkBolu.forEach(p => { 
            container.innerHTML += `
                <div class="form-group">
                    <label>${p.nama}</label>
                    <div class="input-group full-width">
                        <input type="number" id="new-b-res-${p.id}" value="0" class="has-unit text-right" style="padding-right: 95px;">
                        <span class="input-unit">${labelAwal}</span>
                    </div>
                </div>`; 
        }); 
        
        document.getElementById('bahan-modal').style.display = 'flex'; 
        requestAnimationFrame(() => document.getElementById('bahan-modal').classList.add('show')); 
    }
    function simpanBahanBaru() { 
        let nama = document.getElementById('new-b-nama').value; 
        if(!nama) return showToast("Nama Bahan kosong!", "error"); 
        
        let resepBaru = {}; 
        produkBolu.forEach(p => { resepBaru[p.id] = parseFloat(document.getElementById(`new-b-res-${p.id}`).value) || 0; }); 
        
        bahanBaku.push({ id: "b" + Date.now(), nama: nama, harga: parseFloat(document.getElementById('new-b-harga').value) || 0, sedia: 0, isKg: document.getElementById('new-b-satuan').value === 'kg', manualButuh: null, resep: resepBaru }); 
        
        tutupModal('bahan-modal'); 
        document.getElementById('new-b-nama').value = ''; 
        document.getElementById('new-b-harga').value = '0';
       
        initTabelHPP(); 
        saveData(); 
        
        logActivity("CREATE", `Menambah bahan baku baru: ${nama}`); 
        showToast('Bahan berhasil ditambahkan dan disinkronkan'); 
    }


    function bukaPage(pageId, element) { 
        document.querySelectorAll('.page-container').forEach(p => p.classList.remove('active')); 
        document.getElementById(pageId).classList.add('active'); 
        document.querySelectorAll('.nav-item, .bottom-nav-item').forEach(nav => nav.classList.remove('active')); 
        
        if(element) element.classList.add('active'); 
        
        window.scrollTo(0, 0); 
    }
    
    function getFilteredKasForExport() {
        let fMonth = document.getElementById('filter-bulan').value; let fStart = document.getElementById('filter-start').value; let fEnd = document.getElementById('filter-end').value; let fSearch = document.getElementById('filter-search').value.toLowerCase();
        return kas.filter(k => { let pass = true; if(fMonth && !k.t.startsWith(fMonth)) pass = false; if(fStart && k.t < fStart) pass = false; if(fEnd && k.t > fEnd) pass = false; if(fSearch && !k.k.toLowerCase().includes(fSearch)) pass = false; return pass; }).sort((a, b) => a.t.localeCompare(b.t));
    }
    function exportCSV() {
        let filteredKas = getFilteredKasForExport(); if(filteredKas.length === 0) return showToast("Tidak ada data untuk diunduh", "error");
        showLoading('Menyiapkan CSV...');
        setTimeout(() => {
            let csv = "Tanggal,Keterangan,Kas(Rp),Bank(Rp),Bolu(Rp),Sisa Bahan(Rp),Jumlah Total(Rp),Selisih(Rp)\n";
            filteredKas.forEach(k => { let jumlah = k.kas + k.bnk + k.bol + k.sis; csv += `"${k.t}","${k.k}","${k.kas}","${k.bnk}","${k.bol}","${k.sis}","${jumlah}","${k.sel}"\n`; });
            let encodedUri = encodeURI("data:text/csv;charset=utf-8," + csv); let link = document.createElement("a"); link.setAttribute("href", encodedUri); link.setAttribute("download", `Bolu_Sakinah_Kas_${new Date().getTime()}.csv`); document.body.appendChild(link); link.click(); link.remove(); hideLoading(); showToast('CSV Berhasil diunduh!');
        }, 500);
    }

    async function exportPDF() {
        let ready = await initPdfModules();
        if (!ready) return;
        let filteredKas = getFilteredKasForExport(); 
        if(filteredKas.length === 0) return showToast("Tidak ada data untuk diunduh", "error");
        showLoading('Men-generate PDF...');
        setTimeout(() => {
            const { jsPDF } = window.jspdf; const doc = new jsPDF('landscape');
            doc.setFontSize(22); doc.setTextColor(25, 26, 35); doc.text("Laporan Keuangan: Buku Kas", 14, 20); doc.setFontSize(11); doc.setTextColor(75, 75, 75); doc.text(`Bolu Sakinah System | Dicetak pada: ${new Date().toLocaleString('id-ID')}`, 14, 28);
            let sumKas=0, sumBnk=0, sumBol=0, sumSis=0, sumJml=0;
            let tableData = filteredKas.map((k, i) => { let jumlah = k.kas + k.bnk + k.bol + k.sis; sumKas+=k.kas; sumBnk+=k.bnk; sumBol+=k.bol; sumSis+=k.sis; sumJml+=jumlah; return [i+1, k.t, k.k, rp(k.kas), rp(k.bnk), rp(k.bol), rp(k.sis), rp(jumlah), rp(k.sel)]; });
            doc.autoTable({ startY: 35, head: [['No', 'Tanggal', 'Keterangan', 'Kas', 'Bank', 'Bolu', 'Sisa', 'Jumlah', 'Selisih']], body: tableData, foot: [['', '', 'TOTAL', rp(sumKas), rp(sumBnk), rp(sumBol), rp(sumSis), rp(sumJml), '']], theme: 'grid', headStyles: { fillColor: [25, 26, 35], textColor: [255, 255, 255], lineWidth: 0.5, lineColor: [25, 26, 35] }, footStyles: { fillColor: [185, 255, 102], textColor: [25, 26, 35], lineWidth: 0.5, lineColor: [25, 26, 35] }, styles: { fontSize: 9, font: 'helvetica', lineColor: [25, 26, 35], lineWidth: 0.5 } });
            doc.save(`Bolu_Sakinah_Kas_${new Date().getTime()}.pdf`); hideLoading(); showToast('PDF Berhasil diunduh!');
        }, 800);
    }

    window.onload = () => { 
        let waktuLokal = getTanggalLokal();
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
        setupActivityListeners();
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
                        isiReleaseNotes();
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
    function bukaModalManajemenBahan() {
        if(document.getElementById('search-manage-bahan')) document.getElementById('search-manage-bahan').value = '';
        renderListManageBahan();
        document.getElementById('manajemen-bahan-modal').style.display = 'flex';
        requestAnimationFrame(() => document.getElementById('manajemen-bahan-modal').classList.add('show'));
    }

    function renderListManageBahan() {
        const tbody = document.getElementById('list-manage-bahan-body');
        const searchQ = document.getElementById('search-manage-bahan').value.toLowerCase();
        tbody.innerHTML = '';
        let tglEl = document.getElementById('audit-tgl');
        let petEl = document.getElementById('audit-petugas');
        
        if (tglEl && !tglEl.value && typeof getTanggalLokal === 'function') {
            tglEl.value = getTanggalLokal().slice(0, 10);
        }
        if (petEl && (!petEl.value || petEl.value === 'Admin')) {
            petEl.value = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.username : "Admin";
        }

        let htmlBahan = '';
        bahanBaku.forEach((b, i) => {
            if (b.nama.toLowerCase().includes(searchQ)) {
                let unit = b.isKg ? "kg" : "pcs";
                let cleanStok = parseFloat((b.stok || 0).toFixed(3));
                
                htmlBahan += `
                    <div style="background: #ffffff; border: 2px solid var(--border); border-radius: 14px; padding: 18px; box-shadow: 4px 4px 0px var(--border); margin-bottom: 15px;">
                        <div style="font-weight: 800; font-size: 15px; color: var(--primary); margin-bottom: 12px; border-bottom: 2px solid #22c55e; display: inline-block; padding-bottom: 2px;">
                            <i class="fas fa-boxes" style="color: #22c55e; margin-right: 5px;"></i> ${escapeHTML(b.nama)}
                        </div>
                        <div style="display: flex; flex-direction: column;">
                            <div style="display: flex; align-items: center; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #fff; margin-bottom: 8px;">
                                <input type="number" id="edit-m-stok-${i}" value="${cleanStok}" step="0.01" style="height: 46px; width: 100%; border: none; text-align: right; padding-right: 15px; font-size: 17px; font-weight: 900; color: var(--primary); outline: none;" onfocus="this.select()">
                                <span style="font-size: 12px; font-weight: 900; background: #f1f5f9; padding: 0 15px; height: 46px; display: flex; align-items: center; border-left: 1px solid #cbd5e1; color: var(--text-muted); text-transform: lowercase;">${unit}</span>
                            </div>
                            <div style="font-size: 11.5px; color: var(--text-muted); font-weight: 600; background: #f8fafc; padding: 8px 10px; border-radius: 6px; border: 1px dashed #cbd5e1;">
                                <i class="fas fa-desktop"></i> Stok sistem: <span style="color: var(--primary); font-weight: 900;">${cleanStok}</span> ${unit}
                            </div>
                        </div>
                    </div>
                `;
            }
        });

        let htmlBolu = '';
        produkBolu.forEach((p, i) => {
            if (p.nama.toLowerCase().includes(searchQ)) {
                let rPcs = p.rPcs || 12; 
                let stokPcs = p.stokPcs || 0;
                let stokLyg = Math.floor(stokPcs / rPcs);
                let sisaPcs = stokPcs % rPcs;

                htmlBolu += `
                    <div style="background: #ffffff; border: 2px solid var(--border); border-radius: 14px; padding: 18px; box-shadow: 4px 4px 0px var(--border); margin-bottom: 15px;">
                        <div style="font-weight: 800; font-size: 15px; color: var(--primary); margin-bottom: 12px; border-bottom: 2px solid #f59e0b; display: inline-block; padding-bottom: 2px;">
                            <i class="fas fa-birthday-cake" style="color: #f59e0b; margin-right: 5px;"></i> ${escapeHTML(p.nama)}
                        </div>
                        <div style="display: flex; flex-direction: column;">
                            <div style="display: flex; gap: 10px; margin-bottom: 8px;">
                                <div style="display: flex; flex: 1; align-items: center; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #fff;">
                                    <input type="number" id="edit-b-lyg-${i}" value="${stokLyg}" min="0" step="1" style="height: 46px; width: 100%; border: none; text-align: center; font-size: 17px; font-weight: 900; color: var(--primary); outline: none;" onfocus="this.select()">
                                    <span style="font-size: 11px; font-weight: 900; background: #f1f5f9; padding: 0 10px; height: 100%; display: flex; align-items: center; border-left: 1px solid #cbd5e1; color: var(--text-muted);">LYG</span>
                                </div>
                                <div style="display: flex; flex: 1; align-items: center; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; background: #fff;">
                                    <input type="number" id="edit-b-pcs-${i}" value="${sisaPcs}" min="0" step="1" style="height: 46px; width: 100%; border: none; text-align: center; font-size: 17px; font-weight: 900; color: var(--primary); outline: none;" onfocus="this.select()">
                                    <span style="font-size: 11px; font-weight: 900; background: #f1f5f9; padding: 0 10px; height: 100%; display: flex; align-items: center; border-left: 1px solid #cbd5e1; color: var(--text-muted);">PCS</span>
                                </div>
                            </div>
                            <div style="font-size: 11.5px; color: var(--text-muted); font-weight: 600; background: #fffbeb; padding: 8px 10px; border-radius: 6px; border: 1px dashed #fcd34d;">
                                <i class="fas fa-desktop"></i> Stok sistem: <span style="color: var(--primary); font-weight: 900;">${stokLyg}</span> Lyg, <span style="color: var(--primary); font-weight: 900;">${sisaPcs}</span> Pcs
                            </div>
                        </div>
                    </div>
                `;
            }
        });

        if (htmlBahan === '' && htmlBolu === '') {
            tbody.innerHTML = '<div style="padding: 40px 20px; text-align: center; color: var(--text-muted); font-weight: 600;">Data tidak ditemukan.</div>';
        } else {
            let finalHtml = '';
            if (htmlBolu !== '') finalHtml += `<div style="margin-bottom: 30px;"><h4 style="font-size: 13px; font-weight: 900; color: var(--text-muted); margin-bottom: 10px; text-transform: uppercase;">Etalase Bolu</h4>${htmlBolu}</div>`;
            if (htmlBahan !== '') finalHtml += `<div><h4 style="font-size: 13px; font-weight: 900; color: var(--text-muted); margin-bottom: 10px; text-transform: uppercase;">Gudang Bahan</h4>${htmlBahan}</div>`;
            tbody.innerHTML = finalHtml;
        }
    }

    function simpanPerubahanBahan() {
        showLoading("Menyimpan Koreksi Stok...");
        
        let tglAudit = document.getElementById('audit-tgl') ? document.getElementById('audit-tgl').value : "-";
        let petAudit = document.getElementById('audit-petugas') ? document.getElementById('audit-petugas').value : "Admin";

        bahanBaku.forEach((b, i) => {
            const inputStok = document.getElementById(`edit-m-stok-${i}`);
            if (inputStok) b.stok = parseFloat(inputStok.value) || 0;
        });

        produkBolu.forEach((p, i) => {
            const inputLyg = document.getElementById(`edit-b-lyg-${i}`);
            const inputPcs = document.getElementById(`edit-b-pcs-${i}`);
            if (inputLyg && inputPcs) {
                let rPcs = p.rPcs || 12; 
                p.stokPcs = ((parseInt(inputLyg.value) || 0) * rPcs) + (parseInt(inputPcs.value) || 0);
            }
        });

        saveData();
        if(typeof initTabelHPP === 'function') initTabelHPP(); 
        if(typeof renderPenjualan === 'function') renderPenjualan();
        
        setTimeout(() => {
            hideLoading();
            tutupModal('manajemen-bahan-modal');
            showToast("Stok Fisik berhasil dikoreksi!", "success");
        
            logActivity("UPDATE", `Koreksi Audit Stok pada ${tglAudit}. Dilakukan oleh petugas: ${petAudit}`);
        }, 500);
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
    function toggleHistoryChecklist() {
        const area = document.getElementById('area-history-checklist');
        const icon = document.getElementById('icon-toggle-history');
        
        if (area.style.display === 'none' || area.style.display === '') {
            area.style.display = 'block';
            icon.style.transform = 'rotate(180deg)';
            renderChecklistHistory();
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
            renderLaporanPenggunaan();
        } else {
            area.style.display = 'none';
            icon.style.transform = 'rotate(0deg)';
        }
    }
    function toggleKalkulasiHPP() {
        const area = document.getElementById('area-kalkulasi-detail');
        const icon = document.getElementById('icon-toggle-kalkulasi');
        
        if (area.style.display === 'none' || area.style.display === '') {
            area.style.display = 'block';
            icon.style.transform = 'rotate(180deg)';
        } else {
            area.style.display = 'none';
            icon.style.transform = 'rotate(0deg)';
        }
    }
    function toggleFilterKas() {
        const area = document.getElementById('area-filter-kas');
        const btn = event.currentTarget;
        
        if (area.style.display === 'none' || area.style.display === '') {
            area.style.display = 'block';
            btn.innerHTML = '<i class="fas fa-times"></i> <span class="hide-mobile">Tutup Filter</span>';
            btn.classList.add('btn-danger');
            btn.classList.remove('btn-primary');
        } else {
            area.style.display = 'none';
            btn.innerHTML = '<i class="fas fa-filter"></i> <span class="hide-mobile">Filter & Laporan</span>';
            btn.classList.remove('btn-danger');
            btn.classList.add('btn-primary');
        }
    }
    function toggleInputKeuangan() {
        const area = document.getElementById('area-input-keuangan');
        const btn = event.currentTarget;
        
        if (area.style.display === 'none' || area.style.display === '') {
            area.style.display = 'block';
            btn.innerHTML = '<i class="fas fa-times"></i> <span class="hide-mobile">Tutup</span>';
            btn.classList.add('btn-danger');
            btn.classList.remove('btn-primary');
        } else {
            area.style.display = 'none';
            btn.innerHTML = '<i class="fas fa-edit"></i> <span class="hide-mobile">Isi Data</span>';
            btn.classList.remove('btn-danger');
            btn.classList.add('btn-primary');
        }
    }
    function toggleFilterPesanan() {
        const area = document.getElementById('area-filter-pesanan');
        const btn = event.currentTarget;
        
        if (area.style.display === 'none' || area.style.display === '') {
            area.style.display = 'block';
            btn.innerHTML = '<i class="fas fa-times"></i> <span class="hide-mobile">Tutup Pencarian</span>';
            btn.classList.add('btn-danger');
            btn.classList.remove('btn-primary');
        } else {
            area.style.display = 'none';
            btn.innerHTML = '<i class="fas fa-search"></i> <span class="hide-mobile">Cari & Sortir</span>';
            btn.classList.remove('btn-danger');
            btn.classList.add('btn-primary');
        }
    }
    function bukaModalManajemenPelanggan() {
        renderPelangganList();
        const modal = document.getElementById('modal-manajemen-pelanggan');
        modal.style.display = 'flex';
        requestAnimationFrame(() => modal.classList.add('show'));
    }
    function eksekusiTerimaBayar() {
    if (_idxFakturAktif === null) return;

    const rawVal = document.getElementById('input-nominal-bayar').value.replace(/[^0-9]/g, '');
    const nominalBayar = parseFloat(rawVal);

    if (isNaN(nominalBayar) || nominalBayar <= 0) {
        return showToast("Nominal pembayaran tidak valid!", "error");
    }

    penjualan[_idxFakturAktif].dibayar += nominalBayar;
    recalcPenjualan(_idxFakturAktif);
    tutupModal('modal-terima-bayar');
    showToast(`Pembayaran ${rp(nominalBayar)} diterima!`, "success");
    _idxFakturAktif = null;
}

    function syncPenjualanToKas() {
        let targetDate = document.getElementById('filter-date-penjualan').value || getTanggalLokal().slice(0,10);
        let filtered = penjualan.filter(j => j.tgl === targetDate);
        
        if(filtered.length === 0) return showToast("Tidak ada data omset untuk dipindahkan pada tanggal ini!", "error");
        
        let totalOmset = filtered.reduce((sum, j) => sum + (j.total || 0), 0);
        let namaTransaksiKunci = "Omset Penjualan Kasir (" + targetDate.split('-').reverse().join('/') + ")";
        let indexKasAda = kas.findIndex(k => k.t === targetDate && k.k === namaTransaksiKunci);

        if(indexKasAda !== -1) {
            kas[indexKasAda].bol = totalOmset;
            showToast("Nilai omset di Buku Kas berhasil diperbarui!", "success");
        } else {
            kas.push({
                id: "kas_" + Date.now(),
                t: targetDate,
                k: namaTransaksiKunci,
                kas: 0,
                bnk: 0,
                bol: totalOmset,
                sis: 0,
                sel: 0,
                timestamp: Date.now()
            });
            showToast("Sukses menyuntikkan omset penjualan ke Buku Kas!", "success");
        }
        
        saveData();
        if (document.getElementById('page-kas').classList.contains('active')) { renderKas(); }
        logActivity("INTEGRATION", `Sinkronisasi omset harian kasir senilai ${rp(totalOmset)} ke Buku Kas`);
    }
    async function isiReleaseNotes() {
    const ul = document.getElementById('release-notes-list');
    if (!ul) return;
    ul.innerHTML = '<li style="list-style: none; color: var(--text-muted);"><i class="fas fa-spinner fa-spin"></i> Mengecek catatan update terbaru...</li>';

    try {
        const respon = await fetch('./version.json?t=' + new Date().getTime());
        
        if (respon.ok) {
            const data = await respon.json();
     
            let htmlNotes = `<li style="color: var(--primary); font-weight: 900; list-style: none; margin-left: -20px; margin-bottom: 10px; border-bottom: 2px dashed var(--border); padding-bottom: 5px;">Update ${data.versi} (${data.tanggal})</li>`;
            data.fitur.forEach(note => {
                htmlNotes += `<li style="margin-bottom: 6px;">${note}</li>`;
            });
            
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
if (typeof window.daftarSupplier === 'undefined') window.daftarSupplier = [];

setTimeout(() => {
    let saved = localStorage.getItem('bolu_sakinah_data');
    if (saved) {
        try {
            let parsed = JSON.parse(saved);
            if (parsed.daftarSupplier) window.daftarSupplier = parsed.daftarSupplier;
        } catch(e){}
    }
}, 1000);

const originalSaveToLocalSys = saveToLocal;
saveToLocal = function() {
    originalSaveToLocalSys();
    let saved = JSON.parse(localStorage.getItem('bolu_sakinah_data') || '{}');
    saved.daftarSupplier = window.daftarSupplier;
    localStorage.setItem('bolu_sakinah_data', JSON.stringify(saved));
};

const originalSaveDataSys = saveData;
saveData = function() {
    originalSaveDataSys();
    if(isFirebaseReady && isSafeToSave) {
        db.collection('bolu_sakinah').doc('produksi').set({ daftarSupplier: window.daftarSupplier }, { merge: true });
    }
};

function bukaModalManajemenSupplier() {
    renderSupplierList();
    const modal = document.getElementById('modal-manajemen-supplier');
    if(modal) { modal.style.display = 'flex'; requestAnimationFrame(() => modal.classList.add('show')); }
}

function renderSupplierList() {
    const tbody = document.getElementById('list-supplier-db-body');
    if(!tbody) return;
    let html = '';
    [...window.daftarSupplier].sort((a,b) => a.nama.localeCompare(b.nama)).forEach(s => {
        html += `<tr>
            <td style="padding:12px; font-weight:900; color: var(--primary);">${escapeHTML(s.nama)}</td>
            <td style="padding:12px; color: var(--text-muted);">${escapeHTML(s.alamat || '-')}</td>
            <td style="padding:12px; text-align:center;">
                <button class="btn-danger" style="padding:8px 12px; border-radius: 8px;" onclick="hapusSupplierDariDB('${s.id}')"><i class="fas fa-trash"></i></button>
            </td>
        </tr>`;
    });
    tbody.innerHTML = html === '' ? '<tr><td colspan="3" class="text-center">Belum ada data toko/supplier</td></tr>' : html;
}

function tambahSupplierKeDB() {
    let n = document.getElementById('db-supp-nama').value.trim();
    let a = document.getElementById('db-supp-alamat').value.trim();
    if(!n) return showToast("Nama Toko/Supplier harus diisi!", "error");
    if(window.daftarSupplier.some(s => s.nama.toLowerCase() === n.toLowerCase())) return showToast("Nama Toko sudah ada di database!", "error");

    window.daftarSupplier.push({ id: "supp_" + Date.now(), nama: n, alamat: a });
    document.getElementById('db-supp-nama').value = ''; document.getElementById('db-supp-alamat').value = '';
    saveData(); renderSupplierList(); showToast("Data Toko berhasil disimpan!", "success");
}

function hapusSupplierDariDB(id) {
    confirmDelete("Hapus toko/supplier ini dari database secara permanen?", () => {
        window.daftarSupplier = window.daftarSupplier.filter(s => s.id !== id);
        saveData(); renderSupplierList();
    });
}

function filterSupplier(inputEl) {
    let val = (inputEl.value || "").toLowerCase();
    let listEl = document.getElementById('list-supplier-restock');
    if(!listEl) return;
    listEl.innerHTML = '';
    
    let matches = val === '' ? [...window.daftarSupplier] : window.daftarSupplier.filter(s => s.nama.toLowerCase().includes(val));
    matches.sort((a, b) => a.nama.localeCompare(b.nama));
    
    if(matches.length > 0) {
        matches.forEach(s => {
            let li = document.createElement('li');
            li.innerHTML = `<strong><i class="fas fa-store" style="color:var(--success); margin-right:5px;"></i> ${escapeHTML(s.nama)}</strong><br><small style="margin-left: 20px;">${escapeHTML(s.alamat || '')}</small>`;
            li.onmousedown = function(e) { e.preventDefault(); inputEl.value = s.nama; listEl.style.display = 'none'; };
            listEl.appendChild(li);
        });
        listEl.style.display = 'block';
    } else if (val !== '') {
        listEl.innerHTML = `<li style="text-align:center; color:var(--text-muted);"><small>Toko Baru (Akan otomatis tersimpan)</small></li>`;
        listEl.style.display = 'block';
    } else { listEl.style.display = 'none'; }
}
setTimeout(() => {
    if (typeof db !== 'undefined' && isFirebaseReady) {
        db.collection('bolu_sakinah').doc('produksi').onSnapshot((doc) => {
            if (doc.exists) {
                let data = doc.data();
                if (data.daftarSupplier && Array.isArray(data.daftarSupplier)) {
                    window.daftarSupplier = data.daftarSupplier;
                    let modalSupp = document.getElementById('modal-manajemen-supplier');
                    if (modalSupp && modalSupp.classList.contains('show')) {
                        if (typeof renderSupplierList === 'function') renderSupplierList();
                    }
                }
            }
        });
    }
}, 3000);
window.renderHomeMenu = function() {
    if(!sesiAktif) return;
    
    if(document.getElementById("home-user-text")) document.getElementById("home-user-text").innerText = sesiAktif.username;
    if(document.getElementById("home-cabang-text")) document.getElementById("home-cabang-text").innerText = sesiAktif.cabang;
  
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
        {id:"page-penjualan", name:"Kasir Penjualan", icon:"fa-cash-register", bg:"#b9ff66", ownerOnly: false},
        {id:"page-stok", name:"Pemantauan Stok", icon:"fa-boxes", bg:"#fef3c7", ownerOnly: false}, 
        {id:"page-pesanan", name:"Rekap Pesanan", icon:"fa-clipboard-list", bg:"#e0f2fe", ownerOnly: false},
        {id:"page-checklist", name:"Checklist Bahan", icon:"fa-clipboard-check", bg:"#f3e8ff", ownerOnly: false},
        {id:"page-hpp", name:"Restock Bahan", icon:"fa-shopping-cart", bg:"#ffedd5", ownerOnly: true},
        {id:"page-buku-keuangan", name:"Buku Keuangan Terpadu", icon:"fa-landmark", bg:"#dcfce7", ownerOnly: true},
        {id:"page-dashboard", name:"Laba Dan Rugi", icon:"fa-chart-pie", bg:"#ccfbf1", ownerOnly: true},
        {id:"page-pengaturan", name:"Database Master", icon:"fa-tools", bg:"#f1f5f9", ownerOnly: true}
    ];
    
    a.forEach(item => {
        if(item.ownerOnly && sesiAktif.role !== "owner") return;
        e.innerHTML += `
            <div class="accurate-menu-btn" onclick="bukaPage('${item.id}', null)">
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
        let widgetOmset = 0;
        let widgetBoluTerjual = 0;
        if (typeof pesanan !== 'undefined') {
            pesanan.forEach(p => {
                let matchCabang = (userRole === 'owner') ? true : (p.cabang === userCabang);
                if (p.tgl === todayStr && matchCabang) {
                    widgetPesanan++; 
                }
            });
        }
        if (typeof checklistHistory !== 'undefined') {
            checklistHistory.forEach(chk => {
                let matchCabang = (userRole === 'owner') ? true : (chk.cabang === userCabang);
                if (chk.tgl === todayStr && matchCabang) {
                    widgetAdonan += parseFloat(chk.qty || 0);
                }
            });
        }
        if (typeof penjualan !== 'undefined') {
            penjualan.forEach(j => {
                let matchCabang = (userRole === 'owner') ? true : (j.cabang === userCabang);
                if (j.tgl === todayStr && matchCabang) {
                    widgetOmset += (j.total || 0);
                    if (j.items) {
                        j.items.forEach(item => {
                            let qty = parseFloat(item.qtyJual) || 0;
                            let unit = item.unitJual || "Pak";
                            let pcsPerLoyang = 12; 
                            if (typeof produkBolu !== 'undefined') {
                                let pObj = produkBolu.find(x => x.nama === item.prodNama);
                                if (pObj && pObj.rPcs) pcsPerLoyang = pObj.rPcs;
                            }
                            
                            if (unit === 'Pcs') widgetBoluTerjual += qty;
                            else if (unit === 'Pak') widgetBoluTerjual += qty * 6;
                            else if (unit === 'Lyg') widgetBoluTerjual += qty * pcsPerLoyang;
                            else if (unit === 'Ksk') widgetBoluTerjual += qty * 30;
                        });
                    }
                }
            });
        }
        let widgetHero = document.getElementById('hero-summary-cards');
        if (!widgetHero) return;
        if (userRole === 'owner') {
            widgetHero.innerHTML = `
                <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 15px 12px; border-radius: 12px; display: flex; flex-direction: column; justify-content: center; backdrop-filter: blur(5px);">
                    <div style="font-size: 9px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">Omset Hari Ini</div>
                    <div style="font-size: 14px; font-weight: 900; color: var(--secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis;">${typeof rp === 'function' ? rp(widgetOmset) : 'Rp ' + widgetOmset.toLocaleString('id-ID')}</div>
                </div>
                <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 15px 12px; border-radius: 12px; display: flex; flex-direction: column; justify-content: center; backdrop-filter: blur(5px);">
                    <div style="font-size: 9px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">Pesanan Hari Ini</div>
                    <div style="font-size: 14px; font-weight: 900; color: white;">${widgetPesanan} <span style="font-size: 10px; font-weight: 600; color: rgba(255,255,255,0.6);">Antrean</span></div>
                </div>
                <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 15px 12px; border-radius: 12px; display: flex; flex-direction: column; justify-content: center; backdrop-filter: blur(5px);">
                    <div style="font-size: 9px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">Adonan Dibuat</div>
                    <div style="font-size: 14px; font-weight: 900; color: white;">${widgetAdonan} <span style="font-size: 10px; font-weight: 600; color: rgba(255,255,255,0.6);">Loyang</span></div>
                </div>
            `;
        } else {
            widgetHero.innerHTML = `
                <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 15px 12px; border-radius: 12px; display: flex; flex-direction: column; justify-content: center; backdrop-filter: blur(5px);">
                    <div style="font-size: 9px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">Bolu Terjual</div>
                    <div style="font-size: 14px; font-weight: 900; color: var(--secondary);">${widgetBoluTerjual} <span style="font-size: 10px; font-weight: 600; color: rgba(255,255,255,0.6);">Pcs</span></div>
                </div>
                <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 15px 12px; border-radius: 12px; display: flex; flex-direction: column; justify-content: center; backdrop-filter: blur(5px);">
                    <div style="font-size: 9px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">Pesanan Hari Ini</div>
                    <div style="font-size: 14px; font-weight: 900; color: white;">${widgetPesanan} <span style="font-size: 10px; font-weight: 600; color: rgba(255,255,255,0.6);">Antrean</span></div>
                </div>
                <div style="background: rgba(255,255,255,0.05); border: 1px solid rgba(255,255,255,0.1); padding: 15px 12px; border-radius: 12px; display: flex; flex-direction: column; justify-content: center; backdrop-filter: blur(5px);">
                    <div style="font-size: 9px; font-weight: 800; color: rgba(255,255,255,0.6); text-transform: uppercase; margin-bottom: 4px; letter-spacing: 0.5px;">Adonan Dibuat</div>
                    <div style="font-size: 14px; font-weight: 900; color: white;">${widgetAdonan} <span style="font-size: 10px; font-weight: 600; color: rgba(255,255,255,0.6);">Loyang</span></div>
                </div>
            `;
        }
    }
setInterval(() => {
    let clockEl = document.getElementById('hero-clock');
    let dateEl = document.getElementById('hero-date');
    if(clockEl && dateEl) {
        let now = new Date();
        clockEl.innerText = now.toLocaleTimeString('id-ID', {hour12: false});
        dateEl.innerText = now.toLocaleDateString('id-ID', {weekday: 'long', day: 'numeric', month: 'long'});
    }
}, 1000);
