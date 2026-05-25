function initTabelHPP() {
        const tBahan = document.getElementById('tabel-bahan-body');
        if(!tBahan) return; 
        
        let lockStyle = 'readonly style="border:none; box-shadow:none; background:transparent; pointer-events:none; font-size:15px; font-weight:800;"';
        let tBahanHtml = '';

        bahanBaku.forEach((b, i) => {
            let unit = unt(b);
            let roundedHarga = Math.ceil(b.harga / 50) * 50; 

            tBahanHtml += `<tr>
                <td data-label="Nama Bahan">
                    <input type="text" class="wide" value="${b.nama}" onchange="bahanBaku[${i}].nama=this.value; saveData()" ${lockStyle}>
                </td>
                <td data-label="Harga Satuan">
                    <div class="input-group">
                        <span class="input-prefix">Rp</span>
                        <input type="number" class="text-right has-prefix" value="${roundedHarga}" onchange="bahanBaku[${i}].harga=validateNumInput(this); calcHPP()" onfocus="this.select()" ${lockStyle}>
                    </div>
                </td>
                <td data-label="Butuh">
                    <div class="input-group">
                        <input type="number" id="input-butuh-${i}" class="text-right has-unit" value="0" onchange="bahanBaku[${i}].manualButuh=validateNumInput(this); calcHPP()" onfocus="this.select()" ${lockStyle}>
                        <span class="input-unit" id="unit-butuh-${i}">${unit}</span>
                    </div>
                </td>
                <td data-label="Tersedia">
                    <div class="input-group">
                        <input type="number" id="input-sedia-${i}" class="text-right has-unit" value="${b.sedia}" step="0.1" onchange="bahanBaku[${i}].sedia=validateNumInput(this); calcHPP()" onfocus="this.select()" ${lockStyle}>
                        <span class="input-unit" id="unit-sedia-${i}">${unit}</span>
                    </div>
                </td>
                <td data-label="Sisa" id="sisa-${i}" class="danger text-right" style="font-size:14.5px; font-weight:800;">0 ${unit}</td>
                <td data-label="Biaya Butuh" id="jmlKeb-${i}" class="text-right">Rp 0</td>
                <td data-label="Biaya Belanja" id="jmlPem-${i}" class="danger text-right" style="font-size:14.5px; font-weight:800;">Rp 0</td>
            </tr>`;
        });
        
        tBahan.innerHTML = tBahanHtml;
        calcHPP(true); 
    }
    function calcHPP(isRenderOnly = false) {
        let totalPcsSemua = 0, grandTotKebutuhan = 0, grandTotPembelanjaan = 0;
        produkBolu.forEach((p, i) => { let pcs = p.loyang * p.rPcs; totalPcsSemua += pcs; });
        
        bahanBaku.forEach((b, i) => {
            let roundedHarga = Math.ceil(b.harga / 50) * 50;

            let totalGram = 0; 
            produkBolu.forEach(p => { 
                totalGram += (p.loyang / p.rAdonan) * (b.resep[p.id] || 0); 
            }); 
            let autoButuh = b.isKg ? (totalGram / 1000) : totalGram; 
            
            let finalButuh = (b.manualButuh !== null && b.manualButuh !== undefined) ? b.manualButuh : autoButuh;
            let calcButuh = b.isKg ? finalButuh : Math.ceil(finalButuh);
            let calcSedia = getVal(b.sedia);
            let sisaButuh = calcButuh - calcSedia; if(sisaButuh < 0) sisaButuh = 0;
            let calcSisa = b.isKg ? sisaButuh : Math.ceil(sisaButuh);

            let dispButuhVal = calcButuh, dispButuhUnit = unt(b);
            let dispSediaVal = calcSedia, dispSediaUnit = unt(b);
            let dispSisaVal = calcSisa, dispSisaUnit = unt(b);
            
            if (!isModeEditHPP && b.isKg) { 
                if (calcButuh > 0 && calcButuh < 1) { dispButuhVal = calcButuh * 1000; dispButuhUnit = "gram"; }
                if (calcSedia > 0 && calcSedia < 1) { dispSediaVal = calcSedia * 1000; dispSediaUnit = "gram"; }
                if (calcSisa > 0 && calcSisa < 1) { dispSisaVal = calcSisa * 1000; dispSisaUnit = "gram"; }
            }

            let formatButuh = (dispButuhUnit === 'kg') ? parseFloat(dispButuhVal.toFixed(3)) : Math.round(dispButuhVal);
            let formatSedia = (dispSediaUnit === 'kg') ? parseFloat(dispSediaVal.toFixed(3)) : Math.round(dispSediaVal);
            let formatSisa = (dispSisaUnit === 'kg') ? parseFloat(dispSisaVal.toFixed(3)).toString().replace('.', ',') : Math.round(dispSisaVal);

            let inputButuh = document.getElementById(`input-butuh-${i}`);
            if(document.activeElement !== inputButuh) { inputButuh.value = formatButuh; } 
            document.getElementById(`unit-butuh-${i}`).innerText = dispButuhUnit;

            let inputSedia = document.getElementById(`input-sedia-${i}`);
            if(document.activeElement !== inputSedia) { inputSedia.value = formatSedia; } 
            document.getElementById(`unit-sedia-${i}`).innerText = dispSediaUnit;

            document.getElementById(`sisa-${i}`).innerText = `${formatSisa} ${dispSisaUnit}`; 
        
            let jmlKeb = calcButuh * roundedHarga; 
            let jmlPem = calcSisa * roundedHarga; 
            document.getElementById(`jmlKeb-${i}`).innerText = rp(jmlKeb); 
            document.getElementById(`jmlPem-${i}`).innerText = rp(jmlPem);

            grandTotKebutuhan += jmlKeb; 
            grandTotPembelanjaan += jmlPem; 
        });
        
        if (document.getElementById('tot-kebutuhan')) document.getElementById('tot-kebutuhan').innerText = rp(grandTotKebutuhan); 
        if (document.getElementById('tot-pembelanjaan')) document.getElementById('tot-pembelanjaan').innerText = rp(grandTotPembelanjaan);
        if (document.getElementById('tot-pembelanjaan-ringkasan')) document.getElementById('tot-pembelanjaan-ringkasan').innerText = rp(grandTotPembelanjaan);
        
        totalBelanjaGlobal = grandTotPembelanjaan; 
        hitungOwner(true); 
        if (!isRenderOnly) { saveData(); }
    }
    function updateHPPFromLaporan() {
        produkBolu.forEach(p => p.loyang = 0);
        
        laporanPenggunaan.forEach(lap => {
            let listItems = lap.items || [{ prod: lap.prod, qty: lap.qty }];
            
            listItems.forEach(item => {
                let p = produkBolu.find(x => x.nama === item.prod);
                if(p) {
                    p.loyang += getVal(item.qty);
                }
            });
        });
        
        initTabelHPP(); 
    }
    function tambahItemHpp() {
        hppInputItems.push({ prod: "", qty: "" });
        renderHppInput();
        scrollKeFormBaru('hpp-bolu-container');
    }
    function hapusItemHpp(idx) {
        if(hppInputItems.length > 1) {
            hppInputItems.splice(idx, 1);
            renderHppInput();
            updateHPPFromLaporan();
        }
    }
    let hppInputItems = [];
    function renderHppInput() {
        let container = document.getElementById('hpp-bolu-container');
        if(!container) return;
        container.innerHTML = '';
        
        let optionsHtml = '<option value="">-- Pilih Bolu --</option>';
        produkBolu.forEach(p => { optionsHtml += `<option value="${p.nama}">${p.nama}</option>`; });

        hppInputItems.forEach((item, idx) => {
            container.innerHTML += `
            <div class="pesanan-item-row">
                <select class="custom-select wide" onchange="hppInputItems[${idx}].prod=this.value">
                    ${optionsHtml.replace(`value="${item.prod}"`, `value="${item.prod}" selected`)}
                </select>
                <div class="input-group">
                    <input type="number" class="text-right has-unit" placeholder="Qty" value="${item.qty}" min="1" onchange="hppInputItems[${idx}].qty=validateNumInput(this); updateHPPFromLaporan();">
                    <span class="input-unit">Lyg</span>
                </div>
                <button class="btn-danger" onclick="hapusItemHpp(${idx})">
                    <i class="fas fa-times"></i>
                </button>
            </div>
            `;
        });
    }
    function simpanLaporanPenggunaan(cetakLangsung = false) {
        let tgl = document.getElementById('log-tanggal').value;
        let petugas = document.getElementById('log-petugas').value;
        let validItems = hppInputItems.filter(x => x.prod !== "" && getVal(x.qty) > 0);
        if(!tgl || validItems.length === 0 || !petugas) return showToast("Harap isi semua data produksi dengan benar!", "error");
        
        let maxUrutan = 0;
        laporanPenggunaan.forEach(lap => {
            if (lap.no && lap.no.startsWith("PROD-")) {
                let numPart = parseInt(lap.no.split('-')[1]);
                if (!isNaN(numPart) && numPart > maxUrutan) { maxUrutan = numPart; }
            }
        });
        let noUrutOtomatis = "PROD-" + (maxUrutan + 1);

        bahanBaku.forEach(b => {
            let totalButuh = 0;
            validItems.forEach(item => {
                let p = produkBolu.find(x => x.nama === item.prod);
                if(p) {
                    let rasioAdonan = getVal(item.qty) / (p.rAdonan || 1);
                    let gram = rasioAdonan * (b.resep[p.id] || 0);
                    totalButuh += b.isKg ? (gram / 1000) : gram; 
                }
            });
            if (totalButuh > 0) {
                let stokAwal = getVal(b.sedia);
                let sisaStok = stokAwal - totalButuh;
                b.sedia = sisaStok < 0 ? 0 : parseFloat(sisaStok.toFixed(3)); 
            }
        });

        laporanPenggunaan.push({
            id: "lap_" + Date.now(), no: noUrutOtomatis, tgl: tgl,
            items: validItems, prod: validItems.map(x => x.prod).join(", "),
            qty: validItems.reduce((sum, x) => sum + getVal(x.qty), 0), petugas: petugas
        });
        
        saveData(); renderLaporanPenggunaan(); updateHPPFromLaporan(); 
        showToast("Laporan Produksi Disimpan & Stok Gudang Terpotong!", "success");
        if (cetakLangsung) { cetakLaporanPDF(laporanPenggunaan.length - 1); }
        hppInputItems = []; renderHppInput();
    }
    function renderLaporanPenggunaan() {
        let tbody = document.getElementById('tabel-laporan-penggunaan');
        if(!tbody) return;
        
        if(laporanPenggunaan.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-state"><i class="fas fa-folder-open"></i><br>Belum ada laporan penggunaan bahan.</td></tr>`;
            return;
        }
        let htmlContent = ''; 

        laporanPenggunaan.forEach((l, i) => {
            htmlContent += `<tr>
                <td data-label="No. Adonan" style="font-weight:800;">${escapeHTML(l.no)}</td>
                <td data-label="Tanggal">${escapeHTML(l.tgl)}</td>
                <td data-label="Nama Produk">${escapeHTML(l.prod)}</td>
                <td data-label="Qty (loyang)" class="text-right"><b>${escapeHTML(l.qty)}</b> loyang</td>
                <td data-label="Nama Petugas">${escapeHTML(l.petugas)}</td>
                <td data-label="Aksi" class="text-center" style="display: flex; gap: 8px; justify-content: flex-end;">
                    <button class="btn" onclick="cetakLaporanPDF(${i})" title="Cetak PDF"><i class="fas fa-print"></i></button>
                    <button class="btn-danger" onclick="hapusLaporanPenggunaan(${i})" title="Hapus"><i class="fas fa-trash"></i></button>
                </td>
            </tr>`;
        });
        tbody.innerHTML = htmlContent; 
    }
    function hapusLaporanPenggunaan(idx) {
        confirmDelete("Hapus baris laporan penggunaan ini?", () => {
            laporanPenggunaan.splice(idx, 1);
            saveData();
            renderLaporanPenggunaan();
            updateHPPFromLaporan();
        });
    }
    async function cetakLaporanPDF(idx) {   
        let ready = await initPdfModules();
        if (!ready) return;

        let lap = laporanPenggunaan[idx];
        showLoading('Menghitung Biaya & Menyiapkan Laporan A4 Lengkap...');

        setTimeout(() => {
            const { jsPDF } = window.jspdf; 
            const doc = new jsPDF('l', 'mm', 'a4'); 
            doc.setFontSize(22); doc.setFont("helvetica", "bold");
            doc.text("LAPORAN DETAIL BIAYA PRODUKSI & STOK", 148, 15, { align: 'center' });
            
            doc.setFontSize(12); doc.setFont("helvetica", "normal");
            doc.text(`No. Produksi : ${lap.no}`, 14, 25);
            doc.text(`Tanggal      : ${lap.tgl}`, 14, 30);
            doc.text(`Petugas      : ${lap.petugas}`, 14, 35);
            doc.text(`Varian Bolu  : ${lap.prod}`, 14, 40);

            let tableData = [];
            let totalBiayaButuh = 0;
            let totalBiayaBelanja = 0;
            let totalNilaiTersedia = 0;
            let akumulasiBahan = {};
            
            let listBoluCetak = lap.items || [{ prod: lap.prod, qty: lap.qty }];
            listBoluCetak.forEach(item => {
                let p = produkBolu.find(x => x.nama === item.prod);
                if(p) {
                    let qtyLyg = getVal(item.qty);
                    let rasioAdonan = qtyLyg / p.rAdonan;
                    let totalPcs = qtyLyg * p.rPcs;

                    bahanBaku.forEach(b => {
                        let butuh = 0;
                        if (b.isMikaS) butuh = totalPcs / 6;
                        else butuh = b.isKg ? ((rasioAdonan * (b.resep[p.id] || 0)) / 1000) : (rasioAdonan * (b.resep[p.id] || 0));

                        if (butuh > 0) {
                            if (!akumulasiBahan[b.id]) {
                                akumulasiBahan[b.id] = { 
                                    nama: b.nama, 
                                    harga: b.harga, 
                                    butuh: 0, 
                                    tersedia: getVal(b.sedia), 
                                    unit: b.isKg ? 'kg' : 'pcs' 
                                };
                            }
                            akumulasiBahan[b.id].butuh += butuh;
                        }
                    });
                }
            });

            const formatSatuan = (nilai, unit) => {
                if (unit !== 'kg') return Math.ceil(nilai) + " " + unit;
                
                let absVal = Math.abs(nilai);
                if (absVal > 0 && absVal < 1) {
                    return Math.round(nilai * 1000) + " gram";
                } else {
                    let numStr = parseFloat(nilai.toFixed(3)).toString();
                    return numStr.replace('.', ',') + " kg";
                }
            };

            Object.keys(akumulasiBahan).forEach(id => {
                let data = akumulasiBahan[id];
                let jmlButuh = data.butuh;
                let jmlSedia = data.tersedia;
                let sisaButuh = jmlSedia - jmlButuh;
                let jmlBelanja = sisaButuh < 0 ? Math.abs(sisaButuh) : 0;
                let butuhCalc = data.unit === 'kg' ? jmlButuh : Math.ceil(jmlButuh);
                let belanjaCalc = data.unit === 'kg' ? jmlBelanja : Math.ceil(jmlBelanja);
                
                let biayaButuh = butuhCalc * data.harga;
                let biayaBelanja = belanjaCalc * data.harga;
                let nilaiTersedia = jmlSedia * data.harga;

                totalBiayaButuh += biayaButuh;
                totalBiayaBelanja += biayaBelanja;
                totalNilaiTersedia += nilaiTersedia;

                tableData.push([
                    data.nama,
                    formatSatuan(jmlButuh, data.unit),
                    formatSatuan(jmlSedia, data.unit),
                    formatSatuan(sisaButuh, data.unit),
                    rp(data.harga),
                    rp(biayaButuh),
                    rp(biayaBelanja),
                    rp(nilaiTersedia)
                ]);
            });
            doc.autoTable({ 
                startY: 50, 
                head: [[
                    'Nama Bahan', 'Butuh', 'Tersedia', 'Sisa Butuh', 
                    'Harga Satuan', 'Biaya Butuh', 'Biaya Belanja', 'Nilai Tersedia'
                ]], 
                body: tableData, 
                foot: [[
                    { content: 'TOTAL KESELURUHAN', colSpan: 5, styles: { halign: 'right' } }, 
                    rp(totalBiayaButuh), 
                    rp(totalBiayaBelanja), 
                    rp(totalNilaiTersedia)
                ]], 
                theme: 'grid', 
                headStyles: { fillColor: [25, 26, 35], fontSize: 12, halign: 'center' }, 
                footStyles: { fillColor: [185, 255, 102], textColor: [25, 26, 35], fontStyle: 'bold', fontSize: 12 }, 
                columnStyles: { 
                    1: { halign: 'right' }, 2: { halign: 'right' }, 3: { halign: 'right' }, 
                    4: { halign: 'right' }, 5: { halign: 'right' }, 6: { halign: 'right' }, 7: { halign: 'right' } 
                },
                styles: { fontSize: 11 }
            });

            doc.save(`Laporan_Lengkap_${lap.no}.pdf`); 
            hideLoading(); 
            showToast('Laporan A4 Lengkap Berhasil Dibuat!', 'success');
        }, 800);
    }
    //-----------------------------------------------------------------------------------------------------------------//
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
            if(checkboxes[index]) {
                item.checked = checkboxes[index].checked; 
            }
        });

        checklistHistory.push(currentChecklistData);
        saveData();
        renderChecklistHistory();
        cetakChecklistStrukPDF(checklistHistory.length - 1, 'download');
        
        document.getElementById('chk-produk').value = '';
        document.getElementById('chk-qty').value = '';
        document.getElementById('preview-checklist-card').style.display = 'none';
        currentChecklistData = null;
        updateAutoNoAdonan();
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