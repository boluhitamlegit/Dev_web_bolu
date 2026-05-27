function initTabelHPP() {
        const tbodyStok = document.getElementById('tabel-stok-bahan-body');
        const tbodyBeli = document.getElementById('tabel-beli-bahan-body');
        if (!tbodyStok || !tbodyBeli) return;

        let htmlStok = ''; let htmlBeli = '';

        bahanBaku.forEach((b, i) => {
            let unit = typeof unt === 'function' ? unt(b) : (b.unit || "Gram");
            let stok = b.stok || 0;
            let harga = Math.ceil((b.harga || 0) / 50) * 50;
            let stokTampil = Number.isInteger(stok) ? stok : parseFloat(stok).toFixed(2);

            htmlStok += `<tr>
                <td style="font-weight: 800; color: var(--primary);">${escapeHTML(b.nama)}</td>
                <td style="color: var(--text-muted); font-size: 13px;">Rp ${harga.toLocaleString('id-ID')} / ${unit}</td>
                <td style="font-weight: 900; font-size: 15px; color: ${stok <= 0 ? 'var(--danger)' : '#22c55e'};" class="text-right">${stokTampil} ${unit}</td>
            </tr>`;
            htmlBeli += `<tr style="background: #fff;">
                <td style="font-weight: 800; color: var(--primary); border-right: none;">${escapeHTML(b.nama)}</td>
                <td style="border-left: none; padding-right: 0;">
                    <div style="display: flex; align-items: center; justify-content: flex-end; width: 100%;">
                        <input type="number" id="beli-bahan-${i}" class="text-right" value="" placeholder="0" min="0" step="0.01" style="width: 100%; max-width: 120px; padding: 10px; border-radius: 8px 0 0 8px; border: 2px solid #cbd5e1; background: #f8fafc; font-weight: 800; font-size: 15px;" onfocus="this.select()">
                        <span style="font-size: 13px; font-weight: 800; color: var(--text-muted); background: #e2e8f0; padding: 10px; border: 2px solid #cbd5e1; border-left: none; border-radius: 0 8px 8px 0;">${unit}</span>
                    </div>
                </td>
            </tr>`;
        });

        tbodyStok.innerHTML = htmlStok; tbodyBeli.innerHTML = htmlBeli;
        let tglEl = document.getElementById('restock-tanggal');
        let petEl = document.getElementById('restock-petugas');
        if(tglEl && !tglEl.value && typeof getTanggalLokal === 'function') tglEl.value = getTanggalLokal().slice(0,10);
        if(petEl && typeof sesiAktif !== 'undefined' && sesiAktif) petEl.value = sesiAktif.username;
    }
    function calcHPP() { return true; } function updateHPPFromLaporan() { return true; }

    async function simpanPembelianBahan() {
        let tgl = document.getElementById('restock-tanggal').value;
        let petugas = document.getElementById('restock-petugas').value || "Admin";

        let adaPembelian = false; let keranjangBeli = []; let totalBelanja = 0;

        bahanBaku.forEach((b, i) => {
            let inputEl = document.getElementById(`beli-bahan-${i}`);
            if (inputEl) {
                let qty = parseFloat(inputEl.value);
                if (qty > 0) {
                    b.stok = (b.stok || 0) + qty;
                    adaPembelian = true;
                    let harga = Math.ceil((b.harga || 0) / 50) * 50;
                    let sub = qty * harga;
                    totalBelanja += sub;
                    let unit = typeof unt === 'function' ? unt(b) : (b.unit || "Gram");
                    keranjangBeli.push({ nama: b.nama, qty: qty, unit: unit, harga: harga, subtotal: sub });
                    inputEl.value = ''; 
                }
            }
        });

        if (!adaPembelian) return showToast("Isi minimal 1 bahan baku yang dibeli.", "warning");

        saveData(); initTabelHPP(); 
        let ready = await initPdfModules();
        if (!ready) return;

        showLoading('Mencetak Struk Pembelian...');
        setTimeout(() => {
            const { jsPDF } = window.jspdf;
            let totalHeight = 65 + (keranjangBeli.length * 10);
            if(totalHeight < 90) totalHeight = 90;

            const doc = new jsPDF('p', 'mm', [58, totalHeight]);
            doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.text("BUKTI RESTOCK BAHAN", 29, 10, {align: 'center'});
            doc.setFontSize(9); doc.setFont("helvetica", "normal"); doc.text("Bolu Sakinah", 29, 14, {align: 'center'});
            
            doc.setLineWidth(0.3); doc.setLineDashPattern([1, 1], 0); doc.line(3, 18, 55, 18);

            doc.setFontSize(8.5); doc.text(`Tgl : ${tgl}`, 3, 23); doc.text(`Oleh: ${petugas}`, 3, 27);
            doc.line(3, 30, 55, 30);
            
            let currentY = 35;
            keranjangBeli.forEach(item => {
                doc.setFont("helvetica", "bold");
                let nm = item.nama; if(nm.length > 20) nm = nm.substring(0,20)+'...';
                doc.text(nm, 3, currentY); currentY += 4.5;
                
                doc.setFont("helvetica", "normal");
                doc.text(`${item.qty} ${item.unit} x ${rp(item.harga)}`, 3, currentY);
                doc.text(`${rp(item.subtotal)}`, 55, currentY, {align: 'right'});
                currentY += 5;
            });
            
            doc.setLineWidth(0.2); doc.setLineDashPattern([], 0); doc.line(3, currentY, 55, currentY); currentY += 5;

            doc.setFont("helvetica", "bold"); doc.setFontSize(10.5);
            doc.text("TOTAL BELANJA", 3, currentY); doc.text(rp(totalBelanja), 55, currentY, {align: 'right'}); 
            
            doc.save(`Restock_${tgl}_${Date.now()}.pdf`);
            hideLoading(); showToast("Bahan masuk Gudang & Struk Dicetak!", "success");
        }, 800);
    }

    function renderLaporanPenggunaan() {
        let tbody = document.getElementById('tabel-laporan-penggunaan');
        if(!tbody) return;
        let filterDateEl = document.getElementById('restock-tanggal');
        let filterDate = filterDateEl && filterDateEl.value ? filterDateEl.value : (typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : "");
        let dataHarian = laporanPenggunaan.filter(l => l.tgl === filterDate);
        
        if(dataHarian.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-state"><i class="fas fa-folder-open"></i><br>Belum ada penggunaan bahan di tanggal ini.</td></tr>`;
            return;
        }
        
        let htmlContent = ''; 
        let reversedLaporan = [...dataHarian].reverse();
        reversedLaporan.forEach((l) => {
            let realIdx = laporanPenggunaan.findIndex(orig => orig.id === l.id); 
            htmlContent += `<tr>
                <td data-label="No. Adonan" style="font-weight:800;">${escapeHTML(l.no)}</td>
                <td data-label="Tanggal">${escapeHTML(l.tgl)}</td>
                <td data-label="Nama Produk">${escapeHTML(l.prod)}</td>
                <td data-label="Qty (loyang)" class="text-right"><b>${escapeHTML(l.qty)}</b> loyang</td>
                <td data-label="Nama Petugas">${escapeHTML(l.petugas)}</td>
                <td data-label="Aksi" class="text-center">
                    <button class="btn-danger" onclick="hapusLaporanPenggunaan(${realIdx})" title="Hapus Data"><i class="fas fa-trash"></i></button>
                </td>
            </tr>`;
        });
        tbody.innerHTML = htmlContent; 
    }

    function hapusLaporanPenggunaan(idx) {
        confirmDelete("Hapus baris laporan penggunaan ini?", () => {
            laporanPenggunaan.splice(idx, 1);
            saveData(); renderLaporanPenggunaan();
        });
    }

    async function cetakLaporanPenggunaanHarian() {
        let filterDateEl = document.getElementById('restock-tanggal');
        let tgl = filterDateEl && filterDateEl.value ? filterDateEl.value : getTanggalLokal().slice(0,10);
        
        let dataHarian = laporanPenggunaan.filter(l => l.tgl === tgl);
        if(dataHarian.length === 0) return showToast("Tidak ada penggunaan bahan tercatat di tanggal ini.", "error");

        let ready = await initPdfModules();
        if (!ready) return;

        showLoading('Mencetak Laporan...');
        setTimeout(() => {
            const { jsPDF } = window.jspdf;
            let totalHeight = 55 + (dataHarian.length * 15);
            if (totalHeight < 90) totalHeight = 90;

            const doc = new jsPDF('p', 'mm', [58, totalHeight]);
            
            doc.setFontSize(11); doc.setFont("helvetica", "bold"); 
            doc.text("LAPORAN PENGGUNAAN", 29, 10, {align: 'center'});
            doc.setFontSize(9); doc.setFont("helvetica", "normal"); 
            doc.text("Bahan Baku", 29, 14, {align: 'center'});
            
            doc.setLineWidth(0.3); doc.setLineDashPattern([1, 1], 0); doc.line(3, 18, 55, 18);

            doc.setFontSize(8.5); 
            doc.text(`Tgl : ${tgl}`, 3, 23); 
            let waktuCetak = new Date().toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'});
            doc.text(`Jam : ${waktuCetak}`, 3, 27);
            doc.line(3, 30, 55, 30);
            
            let currentY = 35;
            
            dataHarian.forEach((lap, i) => {
                doc.setFont("helvetica", "bold");
                let nm = lap.prod; if(nm.length > 20) nm = nm.substring(0,20)+'...';
                doc.text(`${i+1}. ${nm}`, 3, currentY); currentY += 4.5;
                
                doc.setFont("helvetica", "normal");
                doc.text(`No: ${lap.no}`, 5, currentY);
                doc.text(`${lap.qty} Lyg`, 55, currentY, {align: 'right'});
                currentY += 4.5;
                
                doc.setFontSize(7.5);
                doc.text(`(Petugas: ${lap.petugas})`, 5, currentY);
                doc.setFontSize(8.5);
                currentY += 6;
            });
            
            doc.setLineWidth(0.2); doc.setLineDashPattern([], 0); doc.line(3, currentY, 55, currentY); currentY += 5;
            
            doc.setFontSize(8); doc.setFont("helvetica", "italic");
            doc.text("Bolu Sakinah - Internal System", 29, currentY, {align: 'center'});
            
            doc.save(`Penggunaan_${tgl}.pdf`); 
            hideLoading(); showToast('Laporan Penggunaan Berhasil Diunduh!', 'success');
        }, 800);
    }
    function updateAutoNoAdonan() {
        let tglChk = document.getElementById('chk-tanggal') ? document.getElementById('chk-tanggal').value : null;
        let inputNo = document.getElementById('chk-no-adonan');
        
        if(tglChk && inputNo) {
            let parts = tglChk.split('-');
            let prefixChk = parts[2] + parts[1] + "-"; 
            let maxUrutan = 0;
            checklistHistory.forEach(item => {
                if (item.tgl === tglChk && item.no && item.no.includes(prefixChk)) {
                    let numPart = parseInt(item.no.split('-')[1]);
                    if (!isNaN(numPart) && numPart > maxUrutan) {
                        maxUrutan = numPart;
                    }
                }
            });

            let nextNum = maxUrutan + 1;
            inputNo.value = prefixChk + (nextNum < 10 ? "0" + nextNum : nextNum);
        }
    }
    function generateChecklistPreview() {
        updateAutoNoAdonan(); 
        
        let no = document.getElementById('chk-no-adonan').value;
        let tgl = document.getElementById('chk-tanggal').value;
        let petugas = document.getElementById('chk-petugas').value;
        let prodNama = document.getElementById('chk-produk').value;
        let qtyLyg = getVal(document.getElementById('chk-qty').value); 

        if(!no || !tgl || !petugas || !prodNama || qtyLyg <= 0) return showToast("Harap lengkapi semua data dan jumlah loyang!", "error");
        if (checklistHistory.some(chk => chk.no.toLowerCase() === no.toLowerCase())) return showToast("Gagal! No. Adonan sudah digunakan.", "error");

        let prodObj = produkBolu.find(p => p.nama === prodNama);
        if(!prodObj) return showToast("Produk tidak ditemukan!", "error");
        let rasioAdonan = qtyLyg / (prodObj.rAdonan || 1);
        
        let listBahan = [];
        bahanBaku.forEach(b => {
            let need = 0;
            let nilaiResepMaster = b.resep[prodObj.id] || 0;
            let totalHitungGram = rasioAdonan * nilaiResepMaster;
            need = b.isKg ? (totalHitungGram / 1000) : totalHitungGram;

            if (need > 0) {
                let calcNeedVal, calcUnit;
                if (!b.isKg) { 
                    calcNeedVal = Math.ceil(need);
                    calcUnit = 'pcs';
                } else { 
                    if (need > 0 && need < 1) {
                        calcNeedVal = Math.round(need * 1000);
                        calcUnit = 'gram';
                    } else {
                        calcNeedVal = parseFloat(need.toFixed(3)).toString().replace('.', ',');
                        calcUnit = 'kg';
                    }
                }
                listBahan.push({ nama: b.nama, butuh: calcNeedVal, unit: calcUnit });
            }
        });

        currentChecklistData = {
            id: "chk_" + Date.now(), tgl: tgl, no: no, petugas: petugas,
            prod: prodNama, qty: qtyLyg, items: listBahan,
            waktu_generate: new Date().toLocaleString('id-ID')
        };

        let htmlPreview = `
            <div style="text-align:center; border-bottom: 2px solid var(--primary); padding-bottom:10px; margin-bottom:15px;">
                <h3 style="margin:0;">PENGGUNAAN BAHAN</h3>
                <h4 style="margin:5px 0 0 0;">Bolu Sakinah</h4>
            </div>
            <p><b>No:</b> ${no} | <b>Bolu:</b> ${prodNama} (${qtyLyg} Lyg)</p>
            <div style="border-top: 1px dashed var(--primary); margin:10px 0;"></div>
            <ul style="list-style: none; padding:0;">
        `;
        listBahan.forEach(item => {
            htmlPreview += `<li style="display:flex; align-items:center; gap:10px; margin-bottom:8px; border-bottom:1px dashed #ccc; padding-bottom:5px;">
                <input type="checkbox" style="width:18px; height:18px;">
                <span style="font-weight:700;">${item.nama}</span>
                <span style="margin-left:auto; font-weight:800;">${item.butuh} ${item.unit}</span>
            </li>`;
        });
        htmlPreview += `</ul>`;

        document.getElementById('preview-checklist-content').innerHTML = htmlPreview;
        document.getElementById('preview-checklist-card').style.display = 'block';
    }
    function simpanChecklistData() {
        if (!currentChecklistData) return showToast("Tidak ada data!", "error");
        let checkboxes = document.querySelectorAll('#preview-checklist-content input[type="checkbox"]');
        
        currentChecklistData.items.forEach((item, index) => {
            if(checkboxes[index]) item.checked = checkboxes[index].checked; 
            let bObj = bahanBaku.find(x => x.nama === item.nama);
            if (bObj) {
                let nilaiButuh = parseFloat(item.rawButuh || item.butuh) || 0;
                let unitGudang = typeof unt === 'function' ? unt(bObj) : (bObj.unit || "Gram");
                
                if ((item.unit.toLowerCase() === 'kg') && (unitGudang.toLowerCase() === 'gram')) {
                    nilaiButuh = nilaiButuh * 1000;
                } else if ((item.unit.toLowerCase() === 'gram') && (unitGudang.toLowerCase() === 'kg')) {
                    nilaiButuh = nilaiButuh / 1000;
                }
                
                bObj.stok = (bObj.stok || 0) - nilaiButuh;
            }
        });

        checklistHistory.push(currentChecklistData);
        laporanPenggunaan.push({
            id: "lap_" + Date.now(),
            no: currentChecklistData.no, 
            tgl: currentChecklistData.tgl,
            items: [{ prod: currentChecklistData.prod, qty: currentChecklistData.qty }],
            prod: currentChecklistData.prod,
            qty: currentChecklistData.qty,
            petugas: currentChecklistData.petugas
        });

        saveData();
        renderChecklistHistory();
        renderLaporanPenggunaan(); 
        cetakChecklistStrukPDF(checklistHistory.length - 1, 'download');
        if (typeof selesaiProduksiTambahStok === 'function') {
            selesaiProduksiTambahStok(currentChecklistData.prod, currentChecklistData.qty);
        }
        document.getElementById('chk-produk').value = '';
        document.getElementById('chk-qty').value = '';
        document.getElementById('preview-checklist-card').style.display = 'none';
        currentChecklistData = null;
        if (typeof updateAutoNoAdonan === 'function') updateAutoNoAdonan();
        
        initTabelHPP(); 
    }
    function selesaiProduksiTambahStok(namaBolu, targetLoyang) {
        let pObj = produkBolu.find(x => x.nama === namaBolu);
        if (!pObj) return;
        
        let pcsPerLoyang = pObj.rPcs || 12;
        let totalPcsMasuk = parseInt(targetLoyang) * pcsPerLoyang;
        
        pObj.stokPcs = (pObj.stokPcs || 0) + totalPcsMasuk;
        
        saveData(); 
        if (typeof renderPenjualan === 'function') renderPenjualan();
        showToast(`Stok ${namaBolu} bertambah ${targetLoyang} Loyang!`, "success");
    }
    function renderChecklistHistory() {
        let tbody = document.getElementById('tabel-checklist-history');
        if(!tbody) return;
        
        let searchQ = document.getElementById('search-checklist') ? document.getElementById('search-checklist').value.toLowerCase() : "";
        let filterDate = document.getElementById('filter-date-checklist') ? document.getElementById('filter-date-checklist').value : "";
        
        let filteredHistory = checklistHistory.filter(chk => {
            let matchSearch = (chk.no || "").toLowerCase().includes(searchQ) || 
                              (chk.petugas || "").toLowerCase().includes(searchQ) ||
                              (chk.prod || "").toLowerCase().includes(searchQ);
            let matchDate = filterDate ? (chk.tgl === filterDate) : true;
            return matchSearch && matchDate;
        });

        let tbodyHtml = '';

        if(filteredHistory.length === 0) {
            tbodyHtml = `<tr><td colspan="6" class="empty-state"><i class="fas fa-folder-open"></i><br>History tidak ditemukan.</td></tr>`;
        } else {
            let reversedHistory = [...filteredHistory].reverse();
            reversedHistory.forEach((chk, index) => {
                let realIdx = checklistHistory.findIndex(orig => orig.id === chk.id);
                
                tbodyHtml += `<tr>
                    <td data-label="Tgl & Waktu" style="font-size:12.5px;">${chk.waktu_generate}</td>
                    <td data-label="No. Adonan" style="font-weight:800; color: var(--primary);">${chk.no}</td>
                    <td data-label="Pegawai">${chk.petugas}</td>
                    <td data-label="Varian Bolu">${chk.prod}</td>
                    <td data-label="Jml Loyang" class="text-right"><b>${chk.qty}</b> Loyang</td>
                    <td data-label="Aksi" class="text-center" style="display: flex; gap: 8px; justify-content: flex-end;">
                        <button class="btn" onclick="cetakChecklistStrukPDF(${realIdx}, 'download')" title="Cetak Ulang & Unduh Struk Kasir"><i class="fas fa-print"></i></button>
                        <button class="btn-danger" onclick="hapusChecklistHistory(${realIdx})" title="Hapus"><i class="fas fa-trash"></i></button>
                    </td>
                </tr>`;
            });
        }
        tbody.innerHTML = tbodyHtml;
    }
    function hapusChecklistHistory(idx) {
        confirmDelete("Hapus data history checklist ini?", () => {
            checklistHistory.splice(idx, 1);
            saveData();
            renderChecklistHistory();
        });
    }
    async function cetakChecklistStrukPDF(idx, mode = 'download') { 
        let ready = await initPdfModules();
        if (!ready) return;
        let chk = checklistHistory[idx];
        showLoading('Menyiapkan Struk (Merapikan Margin)...');

        setTimeout(() => {
            const { jsPDF } = window.jspdf;
            let totalPanjang = 80 + (chk.items.length * 8.5); 
            const doc = new jsPDF('p', 'mm', [58, totalPanjang]);

            doc.setFontSize(14); doc.setFont("helvetica", "bold");
            doc.text("PENGGUNAAN BAHAN", 29, 12, {align: 'center'});
            doc.setFontSize(12); doc.text("BOLU SAKINAH", 29, 17, {align: 'center'});
            
            doc.setFont("helvetica", "normal"); doc.setFontSize(10.5);
            doc.text(`Tgl : ${chk.waktu_generate}`, 3, 27);
            doc.text(`Pegawai: ${chk.petugas}`, 3, 33);
            doc.text(`Adonan : ${chk.no}`, 3, 39);
            doc.text(`Bolu   : ${chk.prod}`, 3, 45);
            doc.text(`Jumlah : ${chk.qty} Loyang`, 3, 51);

            doc.setLineWidth(0.5);
            doc.line(3, 55, 55, 55);

            let currentY = 63;
            doc.setFontSize(10.5); doc.setFont("helvetica", "bold");
            
            chk.items.forEach(item => {
                let finalButuh = item.butuh;
                let finalUnit = item.unit;
    
                let namaBahan = item.nama;
                if (namaBahan.length > 12) {
                    namaBahan = namaBahan.substring(0, 12) + '..';
                }

                doc.rect(3, currentY - 3.5, 4.5, 4.5); 
                
                if (item.checked) {
                    doc.setLineWidth(0.8); 
                    doc.line(3.8, currentY - 1.5, 4.8, currentY - 0.2); 
                    doc.line(4.8, currentY - 0.2, 6.8, currentY - 2.8); 
                    doc.setLineWidth(0.5); 
                }
                
                doc.text(`${namaBahan}`, 9, currentY);
                doc.text(`${finalButuh} ${finalUnit}`, 55, currentY, {align: 'right'});
                
                currentY += 8.5; 
            });
            if (mode === 'open') {
                window.open(URL.createObjectURL(doc.output("blob")), "_blank");
                hideLoading();
                showToast('Struk Berhasil Dibuka di Tab Baru!', 'success');
            } else {
                doc.save(`Struk_${chk.no}.pdf`);
                hideLoading();
                showToast('Struk Berhasil Diunduh!', 'success');
            }
            
        }, 500);
    }
    function renderHppInput() {
        if (typeof initTabelHPP === 'function') initTabelHPP();
        if (typeof renderLaporanPenggunaan === 'function') renderLaporanPenggunaan();
    }
    function calcHPP() { 
        if (typeof initTabelHPP === 'function') initTabelHPP(); 
    }
    
    function updateHPPFromLaporan() { 
        if (typeof initTabelHPP === 'function') initTabelHPP(); 
    }
    setInterval(() => {
        let petEl = document.getElementById('restock-petugas');
        if(petEl && !petEl.value && typeof sesiAktif !== 'undefined' && sesiAktif) {
            petEl.value = sesiAktif.username;
        }
    }, 1000);
