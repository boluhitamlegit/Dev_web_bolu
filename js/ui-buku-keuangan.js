
const KAT_PEMASUKAN = ["Penjualan Tunai", "Pelunasan Piutang", "Pendapatan Lain-lain"];
const KAT_PENGELUARAN = [
    "Upah Produksi", 
    "Biaya Bahan Bakar / Gas", 
    "Biaya Listrik Pabrik/Produksi", 
    "Transport Pembelian Bahan", 
    "Jasa Lipat Dus", 
    "Biaya Produksi Lainnya",
    "Biaya Listrik Toko/Operasional", 
    "Biaya Pengiriman", 
    "Upah Pengiriman / Kurir", 
    "Biaya Gaji Pegawai", 
    "Biaya Penyusutan", 
    "Biaya Operasional Lainnya"
];
function updateKategoriFin() {
    let jenis = document.getElementById('form-fin-jenis').value;
    let selectKat = document.getElementById('form-fin-kategori');
    selectKat.innerHTML = '';
    
    if (jenis === 'Pemasukan') {
        KAT_PEMASUKAN.forEach(k => selectKat.innerHTML += `<option value="${k}">${k}</option>`);
    } else {
        let optHPP = '<optgroup label="🏭 BIAYA PRODUKSI (HPP)">';
        let hppArr = ["Upah Produksi", "Biaya Bahan Bakar / Gas", "Biaya Listrik Pabrik/Produksi", "Transport Pembelian Bahan", "Jasa Lipat Dus", "Biaya Produksi Lainnya"];
        hppArr.forEach(k => optHPP += `<option value="${k}">${k}</option>`);
        optHPP += '</optgroup>';
        let optOpex = '<optgroup label="🏪 BIAYA OPERASIONAL TOKO">';
        let opexArr = ["Biaya Listrik Toko/Operasional", "Biaya Pengiriman", "Upah Pengiriman / Kurir", "Biaya Gaji Pegawai", "Biaya Penyusutan", "Biaya Operasional Lainnya", "Prive Owner (Tarik Laba)"];
        opexArr.forEach(k => optOpex += `<option value="${k}">${k}</option>`);
        optOpex += '</optgroup>';
        
        selectKat.innerHTML = optHPP + optOpex;
    }
}
function cegahMutasiSama() {
    let asal = document.getElementById('form-mutasi-asal');
    let tujuan = document.getElementById('form-mutasi-tujuan');
    if (asal.value === tujuan.value) {
        tujuan.value = (asal.value === 'Kas') ? 'Bank' : 'Kas';
    }
}
function bukaModalTransaksiFin() {
    let todayStr = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
    document.getElementById('form-fin-tgl').value = todayStr;
    document.getElementById('form-fin-akun').value = 'Kas';
    document.getElementById('form-fin-jenis').value = 'Pemasukan';
    updateKategoriFin();
    document.getElementById('form-fin-nominal').value = '';
    document.getElementById('form-fin-keterangan').value = '';
    
    let modal = document.getElementById('modal-transaksi-fin');
    modal.style.display = 'flex';
    requestAnimationFrame(() => modal.classList.add('show'));
}
function bukaModalMutasiFin() {
    let todayStr = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
    document.getElementById('form-mutasi-tgl').value = todayStr;
    document.getElementById('form-mutasi-asal').value = 'Kas';
    document.getElementById('form-mutasi-tujuan').value = 'Bank';
    document.getElementById('form-mutasi-nominal').value = '';
    document.getElementById('form-mutasi-keterangan').value = '';
    
    let modal = document.getElementById('modal-mutasi-fin');
    modal.style.display = 'flex';
    requestAnimationFrame(() => modal.classList.add('show'));
}
function simpanTransaksiFin() {
    let tgl = document.getElementById('form-fin-tgl').value;
    let akun = document.getElementById('form-fin-akun').value;
    let jenis = document.getElementById('form-fin-jenis').value;
    let kategori = document.getElementById('form-fin-kategori').value;
    let nominal = parseFloat(document.getElementById('form-fin-nominal').value);
    let keterangan = document.getElementById('form-fin-keterangan').value.trim();

    if (!tgl || isNaN(nominal) || nominal <= 0 || !keterangan) return showToast("Data tidak lengkap/valid!", "error");

    let userName = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.username : "System";

    bukuKeuangan.unshift({
        id: "fin_" + Date.now(),
        tanggal: tgl,
        jenis_transaksi: jenis,
        kategori: kategori,
        akun: akun,
        nominal: nominal,
        keterangan: keterangan,
        user_input: userName,
        timestamp: Date.now()
    });

    saveData();
    renderBukuKeuangan();
    tutupModal('modal-transaksi-fin');
    showToast(`${jenis} via ${akun} berhasil dicatat!`, "success");
}
function simpanMutasiFin() {
    let tgl = document.getElementById('form-mutasi-tgl').value;
    let asal = document.getElementById('form-mutasi-asal').value;
    let tujuan = document.getElementById('form-mutasi-tujuan').value;
    let nominal = parseFloat(document.getElementById('form-mutasi-nominal').value);
    let keterangan = document.getElementById('form-mutasi-keterangan').value.trim();

    if (!tgl || isNaN(nominal) || nominal <= 0 || !keterangan) return showToast("Data tidak lengkap/valid!", "error");
    if (asal === tujuan) return showToast("Asal dan Tujuan tidak boleh sama!", "error");

    let userName = (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.username : "System";

    bukuKeuangan.unshift({
        id: "fin_" + Date.now(),
        tanggal: tgl,
        jenis_transaksi: "Mutasi",
        kategori: "Pindah Buku",
        akun: asal,            
        akun_tujuan: tujuan,   
        nominal: nominal,
        keterangan: keterangan,
        user_input: userName,
        timestamp: Date.now()
    });

    saveData();
    renderBukuKeuangan();
    tutupModal('modal-mutasi-fin');
    showToast(`Mutasi ${asal} ke ${tujuan} berhasil!`, "success");
}
function hapusTransaksiFin(idFin) {
    confirmDelete("Hapus baris catatan keuangan ini secara permanen?", () => {
        bukuKeuangan = bukuKeuangan.filter(bk => bk.id !== idFin);
        saveData();
        renderBukuKeuangan();
        if(typeof db !== 'undefined') db.collection('buku_keuangan').doc(idFin).delete();
    });
}

window.finTabAktif = 'Semua';
window.finTampilSemua = false;
function setFinTab(tabName, btnEl) {
    window.finTabAktif = tabName;
    window.finTampilSemua = false; 
    let btns = document.querySelectorAll('#fin-tabs .fin-tab-btn');
    if (btns.length > 0) {
        btns.forEach(b => b.classList.remove('active'));
        btnEl.classList.add('active');
    }
    renderBukuKeuangan();
}

function toggleFinRiwayat() {
    window.finTampilSemua = !window.finTampilSemua;
    renderBukuKeuangan();
}
function renderBukuKeuangan() {
    let listContainer = document.getElementById('list-buku-keuangan');
    if (!listContainer) return;

    let saldoKas = 0; let saldoBank = 0;
    let gabunganRiwayat = []; 
    bukuKeuangan.forEach(bk => {
        if (bk.jenis_transaksi === 'Pemasukan') {
            if (bk.akun === 'Kas') saldoKas += bk.nominal;
            else if (bk.akun === 'Bank') saldoBank += bk.nominal;
        } else if (bk.jenis_transaksi === 'Pengeluaran') {
            if (bk.akun === 'Kas') saldoKas -= bk.nominal;
            else if (bk.akun === 'Bank') saldoBank -= bk.nominal;
        } else if (bk.jenis_transaksi === 'Mutasi') {
            if (bk.akun === 'Kas') saldoKas -= bk.nominal; else if (bk.akun === 'Bank') saldoBank -= bk.nominal;
            if (bk.akun_tujuan === 'Kas') saldoKas += bk.nominal; else if (bk.akun_tujuan === 'Bank') saldoBank += bk.nominal;
        }
        gabunganRiwayat.push(bk);
    });
    let totalPiutang = 0;
    if (typeof penjualan !== 'undefined') {
        penjualan.forEach(j => {
            let sisa = parseFloat(j.sisaBayar || 0);
            if (sisa > 0) totalPiutang += sisa;

            let dibayar = parseFloat(j.dibayar || 0);
            if (dibayar > 0) {
                let metode = j.metode_bayar || 'Kas';
                if (metode === 'Kas') saldoKas += dibayar; else if (metode === 'Bank') saldoBank += dibayar;

                gabunganRiwayat.push({
                    id: j.id, tanggal: j.tgl || j.tanggal || "-", jenis_transaksi: 'Pemasukan', kategori: 'Penjualan Kasir',
                    akun: metode, nominal: dibayar, keterangan: `Nota: ${j.id} (${j.n || 'Umum'})`,
                    timestamp: j.timestamp || 0, is_auto: true 
                });
            }
        });
    }
    document.getElementById('fin-saldo-kas').innerText = typeof rp === 'function' ? rp(saldoKas) : saldoKas;
    document.getElementById('fin-saldo-bank').innerText = typeof rp === 'function' ? rp(saldoBank) : saldoBank;
    document.getElementById('fin-total-piutang').innerText = typeof rp === 'function' ? rp(totalPiutang) : totalPiutang;
    let filterBulanEl = document.getElementById('fin-filter-bulan');
    if (!filterBulanEl.value) {
        let todayStr = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,7) : new Date().toISOString().slice(0,7);
        filterBulanEl.value = todayStr;
    }
    let filterBulan = filterBulanEl.value;

    let filteredData = gabunganRiwayat.filter(bk => bk.tanggal && bk.tanggal.startsWith(filterBulan));
    if (window.finTabAktif !== 'Semua') {
        filteredData = filteredData.filter(bk => bk.jenis_transaksi === window.finTabAktif);
    }
    
    filteredData.sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));
    let listHtml = '';
    let batasTampil = window.finTampilSemua ? filteredData.length : 2;
    let dataYangDitampilkan = filteredData.slice(0, batasTampil);

    if (filteredData.length === 0) {
        listHtml = `<div style="text-align: center; padding: 30px 10px; color: var(--text-muted); font-weight: 700; font-size: 13px; background: #f8fafc; border-radius: 12px; border: 1px dashed #cbd5e1;"><i class="fas fa-folder-open" style="font-size: 24px; margin-bottom: 10px; color: #cbd5e1;"></i><br>Belum ada transaksi di tab ini.</div>`;
    } else {
        dataYangDitampilkan.forEach(bk => {
            let symbol = ''; let valColor = ''; let iconClass = ''; let iconHtml = ''; let textAkun = '';
            
            if (bk.jenis_transaksi === 'Pemasukan') {
                symbol = '+'; valColor = '#16a34a'; iconClass = 'in'; iconHtml = '<i class="fas fa-arrow-down"></i>';
                textAkun = bk.akun;
            } else if (bk.jenis_transaksi === 'Pengeluaran') {
                symbol = '-'; valColor = '#dc2626'; iconClass = 'out'; iconHtml = '<i class="fas fa-arrow-up"></i>';
                textAkun = bk.akun;
            } else if (bk.jenis_transaksi === 'Mutasi') {
                symbol = ''; valColor = '#0284c7'; iconClass = 'mut'; iconHtml = '<i class="fas fa-exchange-alt"></i>';
                textAkun = `${bk.akun} ➔ ${bk.akun_tujuan}`;
            }
            let btnHapus = bk.is_auto 
                ? `<div style="font-size: 8.5px; font-weight: 800; color: #94a3b8; background: #f1f5f9; padding: 3px 6px; border-radius: 4px;"><i class="fas fa-lock"></i> Auto</div>` 
                : `<button onclick="hapusTransaksiFin('${bk.id}')" style="background: transparent; border: none; color: #fca5a5; cursor: pointer; padding: 2px 4px; font-size: 11px;"><i class="fas fa-trash-alt"></i></button>`;

            listHtml += `
            <div class="fin-list-item">
                <div class="fin-icon-box ${iconClass}">${iconHtml}</div>
                
                <div class="fin-item-body">
                    <div class="fin-item-title">${escapeHTML(bk.keterangan)}</div>
                    <div class="fin-item-subtitle">
                        <span style="color: var(--primary); font-weight: 800;">${bk.tanggal.slice(8,10)}/${bk.tanggal.slice(5,7)}</span> &bull; 
                        <span>${escapeHTML(bk.kategori)}</span>
                    </div>
                    <div style="font-size: 8.5px; font-weight: 700; color: #94a3b8; font-family: monospace; margin-top: 3px; letter-spacing: 0.5px;"><i class="fas fa-receipt"></i> ${bk.id}</div>
                </div>

                <div class="fin-item-right">
                    <div class="fin-item-nominal" style="color: ${valColor};">${symbol} ${typeof rp === 'function' ? rp(bk.nominal) : bk.nominal}</div>
                    <div style="display: flex; align-items: center; gap: 6px;">
                        <span class="fin-badge-akun">${textAkun}</span>
                        ${btnHapus}
                    </div>
                </div>
            </div>`;
        });
    }

    listContainer.innerHTML = listHtml;
    if (filteredData.length > 2) {
        let btnText = window.finTampilSemua ? `<i class="fas fa-chevron-up"></i> Sembunyikan` : `<i class="fas fa-chevron-down"></i> Tampilkan Semua (${filteredData.length} Transaksi)`;
        listContainer.innerHTML += `<button class="fin-btn-more" onclick="toggleFinRiwayat()">${btnText}</button>`;
    }
}
setTimeout(() => { if (document.getElementById('page-buku-keuangan')) renderBukuKeuangan(); }, 1500);

function togglePanelHPP() {
    let panel = document.getElementById('panel-kalkulasi-hpp');
    if (panel.style.display === 'none' || panel.style.display === '') {
        panel.style.display = 'block';
        let todayStr = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
        document.getElementById('hpp-filter-tgl').value = todayStr;
        kalkulasiHPP(); 
    } else {
        panel.style.display = 'none';
    }
}

function kalkulasiHPP() {
    let tgl = document.getElementById('hpp-filter-tgl').value;
    if (!tgl) return;

    let totalBiayaBahan = 0;
    let totalProduksiLoyang = 0;
    if (typeof checklistHistory !== 'undefined' && typeof bahanBaku !== 'undefined') {
        let chkHariIni = checklistHistory.filter(c => c.tgl === tgl);
        chkHariIni.forEach(chk => {
            totalProduksiLoyang += parseFloat(chk.qty || 0);
            if (chk.items) {
                chk.items.forEach(item => {
                    let masterBahan = bahanBaku.find(b => b.nama === item.prod);
                    let hargaBahan = masterBahan ? (masterBahan.harga || 0) : 0;
                    totalBiayaBahan += (hargaBahan * parseFloat(item.qty || 0));
                });
            }
        });
    }
    let totalOverhead = 0;
    let overheadCategories = ["Biaya Produksi", "Biaya Operasional", "Gaji / Upah Pegawai", "Biaya Lain-lain"];
    
    bukuKeuangan.forEach(bk => {
        if (bk.tanggal === tgl && bk.jenis_transaksi === 'Pengeluaran' && overheadCategories.includes(bk.kategori)) {
            totalOverhead += parseFloat(bk.nominal || 0);
        }
    });
    let totalBiayaKeseluruhan = totalBiayaBahan + totalOverhead;
    let hppPerLoyang = totalProduksiLoyang > 0 ? (totalBiayaKeseluruhan / totalProduksiLoyang) : 0;
    document.getElementById('hpp-val-bahan').innerText = typeof rp === 'function' ? rp(totalBiayaBahan) : "Rp " + totalBiayaBahan;
    document.getElementById('hpp-val-overhead').innerText = typeof rp === 'function' ? rp(totalOverhead) : "Rp " + totalOverhead;
    document.getElementById('hpp-val-loyang').innerText = totalProduksiLoyang + " Loyang";
    document.getElementById('hpp-val-final').innerText = typeof rp === 'function' ? rp(hppPerLoyang) : "Rp " + Math.round(hppPerLoyang);
}
const originalRenderBukuKeuangan = renderBukuKeuangan;
renderBukuKeuangan = function() {
    originalRenderBukuKeuangan(); 
    let panelHpp = document.getElementById('panel-kalkulasi-hpp');
    if (panelHpp && panelHpp.style.display === 'block') {
        kalkulasiHPP(); 
    }
}
async function cetakPDFPiutang() {
    if (typeof penjualan === 'undefined' || penjualan.length === 0) {
        if(typeof showToast === 'function') showToast("Belum ada data transaksi penjualan.", "error");
        return;
    }

    let piutangList = penjualan.filter(j => (j.sisaBayar || 0) > 0);
    
    if (piutangList.length === 0) {
        if(typeof showToast === 'function') showToast("Alhamdulillah, tidak ada piutang pelanggan saat ini.", "success");
        return;
    }

    if(typeof showLoading === 'function') showLoading('Menyiapkan Dokumen Resmi...');
    
    setTimeout(async () => {
        if (typeof initPdfModules === 'function') {
            let ready = await initPdfModules();
            if (!ready) { if(typeof hideLoading === 'function') hideLoading(); return; }
        }
        
        const { jsPDF } = window.jspdf;
        const doc = new jsPDF('p', 'mm', 'a4');
        let tglCetak = typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : new Date().toISOString().slice(0,10);
        
        let groupedData = {};
        let grandTotal = 0;
        
        piutangList.forEach(p => {
            let nama = (p.n && p.n.trim() !== "") ? p.n.trim() : "Hamba Allah (Tanpa Nama)";
            if (!groupedData[nama]) groupedData[nama] = [];
            groupedData[nama].push(p);
            grandTotal += p.sisaBayar;
        });
        function addWatermarkAndFooter(docParam, pageNumber) {
            docParam.setFont("helvetica", "bold");
            docParam.setFontSize(65);
            docParam.setTextColor(240, 244, 248); 
            docParam.text("BOLU SAKINAH", 105, 170, { align: "center", angle: 45 });
            docParam.setFont("helvetica", "italic");
            docParam.setFontSize(8);
            docParam.setTextColor(150, 150, 150);
            docParam.setLineWidth(0.2);
            docParam.line(15, 282, 195, 282); 
            
            let timeStr = new Date().toLocaleTimeString('id-ID');
            docParam.text(`Dicetak otomatis oleh Sistem Operasional Bolu Sakinah pada: ${tglCetak} ${timeStr}`, 15, 287);
            docParam.text(`Halaman ${pageNumber}`, 195, 287, { align: "right" });
            
            docParam.setTextColor(0, 0, 0); 
        }

        let currentPage = 1;
        addWatermarkAndFooter(doc, currentPage);
        doc.setFont("helvetica", "bold");
        doc.setFontSize(18);
        doc.setTextColor(15, 23, 42); 
        doc.text("BOLU SAKINAH", 105, 22, { align: "center" });
        
        doc.setFontSize(9);
        doc.setTextColor(100, 116, 139);
        doc.text("Pusat Produksi & Penjualan Bolu Berkualitas", 105, 27, { align: "center" });
        
        doc.setFontSize(13);
        doc.setTextColor(0, 0, 0);
        doc.text("LAPORAN RINCIAN PIUTANG PELANGGAN", 105, 36, { align: "center" });
        
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.text(`Per Tanggal: ${tglCetak}`, 105, 42, { align: "center" });
        
        doc.setLineWidth(0.8);
        doc.line(15, 46, 195, 46);

        let startY = 55;
        for (let pelanggan in groupedData) {
            if (startY > 250) { 
                doc.addPage(); 
                currentPage++;
                addWatermarkAndFooter(doc, currentPage);
                startY = 25; 
            }
            doc.setFillColor(241, 245, 249); 
            doc.rect(15, startY - 5, 180, 8, 'F');
            
            doc.setFont("helvetica", "bold");
            doc.setFontSize(10.5);
            doc.text(`Pelanggan : ${pelanggan}`, 18, startY + 0.5);
            startY += 8;
            doc.setFontSize(8.5);
            doc.setTextColor(100, 116, 139);
            doc.text("NO", 18, startY);
            doc.text("NO. TRANSAKSI", 30, startY);
            doc.text("TANGGAL", 90, startY);
            doc.text("SISA PIUTANG", 170, startY, { align: "right" });
            
            doc.setLineWidth(0.2);
            doc.line(15, startY + 2, 195, startY + 2);
            startY += 7;
            
            doc.setFont("helvetica", "normal");
            doc.setTextColor(0, 0, 0);
            
            let listTransaksi = groupedData[pelanggan];
            listTransaksi.forEach((trx, i) => {
                if (startY > 260) { 
                    doc.addPage(); 
                    currentPage++;
                    addWatermarkAndFooter(doc, currentPage);
                    startY = 25; 
                }
                
                let tglTrx = trx.tgl || trx.tanggal || "-";
                let nominalRp = typeof rp === 'function' ? rp(trx.sisaBayar) : "Rp " + trx.sisaBayar;
                
                doc.text(`${i + 1}`, 18, startY);
                doc.text(`${trx.id}`, 30, startY);
                doc.text(`${tglTrx}`, 90, startY);
                doc.text(`${nominalRp}`, 170, startY, { align: "right" });
                doc.setDrawColor(226, 232, 240);
                doc.line(15, startY + 2, 195, startY + 2);
                doc.setDrawColor(0, 0, 0);
                
                startY += 6;
            });
            
            startY += 6; 
        }
        if (startY > 210) { 
            doc.addPage(); 
            currentPage++;
            addWatermarkAndFooter(doc, currentPage);
            startY = 25; 
        }
        
        doc.setLineWidth(0.8);
        doc.line(15, startY, 195, startY);
        startY += 8;
        
        doc.setFont("helvetica", "bold");
        doc.setFontSize(12);
        let totalStr = typeof rp === 'function' ? rp(grandTotal) : "Rp " + grandTotal;
        doc.text(`TOTAL KESELURUHAN PIUTANG`, 15, startY);
        doc.setTextColor(220, 38, 38); 
        doc.text(`${totalStr}`, 170, startY, { align: "right" });
        doc.setTextColor(0, 0, 0);
        startY += 25;
        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.text(`Tasikmalaya, ${tglCetak}`, 160, startY, { align: "center" });
        startY += 5;
        doc.text("Bagian Keuangan", 160, startY, { align: "center" });
        
        startY += 25;
        doc.setFont("helvetica", "bold");
        doc.text("", 160, startY, { align: "center" });
        doc.setLineWidth(0.3);
        doc.line(135, startY + 1, 185, startY + 1);
        doc.save(`Laporan_Piutang_${tglCetak}.pdf`);
        
        if(typeof hideLoading === 'function') hideLoading();
        if(typeof showToast === 'function') showToast("Laporan Resmi berhasil diunduh!", "success");

    }, 800);
}
