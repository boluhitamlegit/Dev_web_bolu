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
                <td style="font-weight: 900; font-size: 15px; color: ${stok <= 0 ? 'var(--danger)' : '#22c55e'};" class="text-right">${stokTampil} ${unit}</td>
            </tr>`;
            htmlBeli += `<tr style="background: #fff; border-bottom: 1px solid #e2e8f0;">
                <td colspan="2" style="border: none; padding: 0;">
                    <div style="padding: 20px 15px;">
                        
                        <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 15px; gap: 10px;">
                            <div style="font-weight: 900; color: var(--primary); font-size: 15px;">${escapeHTML(b.nama)}</div>
                            
                            <div style="display: flex; align-items: center; background: #fff; border: 1px solid #cbd5e1; border-radius: 8px; overflow: hidden; width: 135px; box-shadow: 0 2px 4px rgba(0,0,0,0.02);">
                                <span style="font-size: 12px; font-weight: 800; color: var(--primary); padding: 0 12px; background: #f8fafc; height: 42px; display: flex; align-items: center; border-right: 1px solid #e2e8f0;">Rp</span>
                                <input type="number" id="beli-harga-${i}" value="${harga}" oninput="hitungTotalBeliBahan()" style="height: 42px; font-size: 15px; font-weight: 800; width: 100%; border: none; background: transparent; padding: 0 12px; outline: none; color: var(--primary); text-align: right;" onfocus="this.select()">
                            </div>
                        </div>

                        <div style="border-top: 1px dashed #cbd5e1; margin-bottom: 15px;"></div>

                        <div style="display: flex; justify-content: space-between; align-items: center; gap: 10px;">
                            <div style="font-size: 14px; font-weight: 900; color: var(--text-muted); white-space: nowrap;" id="subtotal-beli-${i}">Rp 0</div>
                            
                            <div style="display: flex; align-items: center; box-shadow: 0 2px 4px rgba(0,0,0,0.02); border-radius: 8px;">
                                <input type="number" id="beli-bahan-${i}" class="text-right" value="" placeholder="0" min="0" step="0.01" oninput="hitungTotalBeliBahan()" style="width: 75px; height: 44px; padding: 0 12px; border-radius: 8px 0 0 8px; border: 1px solid #cbd5e1; background: #fff; font-weight: 900; font-size: 18px; outline: none; color: var(--primary);" onfocus="this.select()">
                                <span style="font-size: 12px; font-weight: 800; color: var(--text-muted); background: #e2e8f0; padding: 0 12px; height: 44px; display: flex; align-items: center; border: 1px solid #cbd5e1; border-left: none; border-radius: 0 8px 8px 0; text-transform: lowercase;">${unit}</span>
                            </div>
                        </div>
                        
                    </div>
                </td>
            </tr>`;
        });

        tbodyStok.innerHTML = htmlStok; 
        tbodyBeli.innerHTML = htmlBeli;

        let tglEl = document.getElementById('restock-tanggal');
        let petEl = document.getElementById('restock-petugas');
        if(tglEl && !tglEl.value && typeof getTanggalLokal === 'function') tglEl.value = getTanggalLokal().slice(0,10);
        if(petEl && typeof sesiAktif !== 'undefined' && sesiAktif) petEl.value = sesiAktif.username;
        
        hitungTotalBeliBahan(); 
    }
    function hitungTotalBeliBahan() {
        let totalKotor = 0;
        if (typeof bahanBaku !== 'undefined') {
            bahanBaku.forEach((b, i) => {
                let inputEl = document.getElementById(`beli-bahan-${i}`);
                let hargaEl = document.getElementById(`beli-harga-${i}`);
                let subEl = document.getElementById(`subtotal-beli-${i}`);

                if (inputEl && hargaEl) {
                    let qty = parseFloat(inputEl.value) || 0;
                    let harga = parseFloat(hargaEl.value) || 0;
                    let sub = qty * harga;
                    totalKotor += sub;
                    
                    if (subEl) {
                        subEl.innerText = rp(sub); 
                        if (qty > 0) {
                            subEl.style.color = '#10b981'; 
                            subEl.style.fontWeight = '900';
                        } else {
                            subEl.style.color = 'var(--text-muted)';
                            subEl.style.fontWeight = '800';
                        }
                    }
                }
            });
        }

        let retur = parseFloat(document.getElementById('restock-retur') ? document.getElementById('restock-retur').value : 0) || 0;
        let diskon = parseFloat(document.getElementById('restock-diskon') ? document.getElementById('restock-diskon').value : 0) || 0;
        
        let totalPotongan = retur + diskon;
        let bersih = totalKotor - totalPotongan;
        if (bersih < 0) bersih = 0; 

        if(document.getElementById('restock-kotor')) document.getElementById('restock-kotor').innerText = rp(totalKotor);
        if(document.getElementById('restock-total-potongan')) document.getElementById('restock-total-potongan').innerText = rp(totalPotongan);
        if(document.getElementById('restock-bersih')) document.getElementById('restock-bersih').innerText = rp(bersih);
    }
    function calcHPP() { return true; } function updateHPPFromLaporan() { return true; }

    async function simpanPembelianBahan() {
        let tglEl = document.getElementById('restock-tanggal');
        let tgl = tglEl ? tglEl.value : (typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : "");
        let petugas = document.getElementById('restock-petugas').value || "Admin";

        let adaPembelian = false; 
        let keranjangBeli = []; 
        let totalKotor = 0;

        bahanBaku.forEach((b, i) => {
            let inputEl = document.getElementById(`beli-bahan-${i}`);
            let hargaEl = document.getElementById(`beli-harga-${i}`);
            if (inputEl && hargaEl) {
                let qty = parseFloat(inputEl.value);
                if (qty > 0) {
                    let hargaBaru = parseFloat(hargaEl.value) || 0;
                    
                    b.harga = hargaBaru;
                    b.stok = (b.stok || 0) + qty; 
                    adaPembelian = true;
                    
                    let sub = qty * hargaBaru;
                    totalKotor += sub;
                    let unit = typeof unt === 'function' ? unt(b) : (b.unit || "Gram");
                    keranjangBeli.push({ nama: b.nama, qty: qty, unit: unit, harga: hargaBaru, subtotal: sub });
                    inputEl.value = ''; 
                }
            }
        });

        let returInput = document.getElementById('restock-retur');
        let diskonInput = document.getElementById('restock-diskon');
        let retur = parseFloat(returInput ? returInput.value : 0) || 0;
        let diskon = parseFloat(diskonInput ? diskonInput.value : 0) || 0;

        if (!adaPembelian && retur === 0 && diskon === 0) return showToast("Isi minimal 1 bahan yang dibeli atau nominal retur.", "warning");

        let totalPotongan = retur + diskon;
        let bersih = totalKotor - totalPotongan;
        if(bersih < 0) bersih = 0;

        if (adaPembelian || retur > 0 || diskon > 0) {
            let itemsMasuk = keranjangBeli.map(k => ({
                prod: `${k.nama} (${k.unit})`,
                qty: k.qty
            }));
            
            if(itemsMasuk.length === 0) itemsMasuk.push({ prod: "Potongan / Retur Pembelian", qty: 0 });

            laporanPenggunaan.push({
                id: "lap_" + Date.now(),
                no: "IN-" + Date.now().toString().slice(-6),
                tgl: tgl,
                prod: "RESTOCK BAHAN", 
                qty: keranjangBeli.length > 0 ? keranjangBeli.length : 1,
                petugas: petugas,
                items: itemsMasuk
            });
        }

        saveData(); 
        initTabelHPP(); 
        if (typeof renderLaporanPenggunaan === 'function') renderLaporanPenggunaan();

        if(returInput) returInput.value = '0';
        if(diskonInput) diskonInput.value = '0';
        hitungTotalBeliBahan();
        let ready = await initPdfModules();
        if (!ready) return;

        showLoading('Mencetak Struk Pembelian...');
        setTimeout(() => {
            const { jsPDF } = window.jspdf;
            let baseHeader = 40;
            let itemHeight = keranjangBeli.length > 0 ? (keranjangBeli.length * 10) : 10;
            let footerHeight = 45; 
            let marginBawah = 25; 
            let totalHeight = baseHeader + itemHeight + footerHeight + marginBawah;

            const doc = new jsPDF('p', 'mm', [58, totalHeight]);
            
            doc.setFontSize(11); doc.setFont("helvetica", "bold"); doc.text("BUKTI PEMBELIAN", 29, 10, {align: 'center'});
            doc.setFontSize(9); doc.setFont("helvetica", "normal"); doc.text("Bolu Sakinah", 29, 14, {align: 'center'});
            
            doc.setLineWidth(0.3); doc.setLineDashPattern([1, 1], 0); doc.line(3, 18, 55, 18);

            doc.setFontSize(8.5); doc.text(`Tgl : ${tgl}`, 3, 23); doc.text(`Oleh: ${petugas}`, 3, 27);
            doc.line(3, 30, 55, 30);
            
            let currentY = 35;
            
            if (keranjangBeli.length > 0) {
                keranjangBeli.forEach(item => {
                    doc.setFont("helvetica", "bold");
                    let nm = item.nama; if(nm.length > 20) nm = nm.substring(0,20)+'...';
                    doc.text(nm, 3, currentY); currentY += 4.5;
                    
                    doc.setFont("helvetica", "normal");
                    doc.text(`${item.qty} ${item.unit} x ${rp(item.harga)}`, 3, currentY);
                    doc.text(`${rp(item.subtotal)}`, 55, currentY, {align: 'right'});
                    currentY += 5;
                });
            } else {
                doc.setFont("helvetica", "italic");
                doc.text("- Hanya Transaksi Retur/Diskon -", 29, currentY, {align: 'center'}); currentY += 5;
            }
            
            doc.setLineWidth(0.2); doc.setLineDashPattern([], 0); doc.line(3, currentY, 55, currentY); currentY += 5;
            doc.setFont("helvetica", "normal"); doc.setFontSize(8.5);
            doc.text("Pembelian Kotor", 3, currentY); doc.text(rp(totalKotor), 55, currentY, {align: 'right'}); currentY += 4.5;
            doc.text("Retur Beli", 3, currentY); doc.text("- " + rp(retur), 55, currentY, {align: 'right'}); currentY += 4.5; 
            doc.text("Potongan/Diskon", 3, currentY); doc.text("- " + rp(diskon), 55, currentY, {align: 'right'}); currentY += 5;

            doc.setLineDashPattern([1, 1], 0); doc.line(3, currentY, 55, currentY); currentY += 5;

            doc.setFont("helvetica", "bold"); doc.setFontSize(8);
            doc.text("PEMBELIAN BERSIH", 3, currentY); doc.text(rp(bersih), 55, currentY, {align: 'right'}); 
            
            currentY += 8;
            doc.setFont("helvetica", "italic"); doc.setFontSize(7.5);
            doc.text("Bolu Sakinah - Internal System", 29, currentY, {align: 'center'});

            doc.save(`Pembelian_${tgl}_${Date.now()}.pdf`);
            hideLoading(); showToast("Data Disimpan & Struk Dicetak!", "success");
        }, 800);
    }

    function renderLaporanPenggunaan() {
        let tbody = document.getElementById('tabel-laporan-penggunaan');
        if(!tbody) return;
        
        let filterDateEl = document.getElementById('restock-tanggal');
        let filterDate = filterDateEl && filterDateEl.value ? filterDateEl.value : (typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : "");
        
        let dataHarian = laporanPenggunaan.filter(l => l.tgl === filterDate);
        
        if(dataHarian.length === 0) {
            tbody.innerHTML = `<tr><td colspan="6" class="empty-state"><i class="fas fa-folder-open"></i><br>Belum ada pergerakan bahan di tanggal ini.</td></tr>`;
            return;
        }
        
        let htmlContent = ''; 
        let rekapMasuk = {};
        let rekapKeluar = {};

        let reversedLaporan = [...dataHarian].reverse();
        
        reversedLaporan.forEach((l) => {
            let realIdx = laporanPenggunaan.findIndex(orig => orig.id === l.id); 
            
            let isRestock = l.prod === "RESTOCK BAHAN";
            let rowColor = isRestock ? 'background-color: rgba(34, 197, 94, 0.05);' : '';
            let icon = isRestock ? '<i class="fas fa-arrow-down" style="color:#22c55e;" title="Bahan Masuk"></i>' : '<i class="fas fa-arrow-up" style="color:#ef4444;" title="Bahan Keluar"></i>';
            let qtyText = isRestock ? `<b>${l.qty}</b> Jenis` : `<b>${l.qty}</b> Lyg`;
            let detailItemsHtml = '';
            if (l.items && l.items.length > 0) {
                detailItemsHtml = `<div style="margin-top: 8px; font-size: 11.5px; color: var(--text-muted); display: flex; flex-direction: column; gap: 5px; width: 100%;">`;
                l.items.forEach(it => {
                    let displayQty = Number.isInteger(it.qty) ? it.qty : parseFloat(it.qty).toFixed(2);
                    detailItemsHtml += `
                    <div style="display: flex; justify-content: flex-end; gap: 8px; width: 100%;">
                        <span style="text-align: right;">${it.prod}</span> 
                        <b style="white-space: nowrap;">${displayQty}</b>
                    </div>`;

                    if (isRestock) {
                        if (!rekapMasuk[it.prod]) rekapMasuk[it.prod] = 0;
                        rekapMasuk[it.prod] += parseFloat(it.qty) || 0;
                    } else {
                        if (!rekapKeluar[it.prod]) rekapKeluar[it.prod] = 0;
                        rekapKeluar[it.prod] += parseFloat(it.qty) || 0;
                    }
                });
                detailItemsHtml += `</div>`;
            }

            let judulKeterangan = isRestock ? `<b>RESTOCK BAHAN</b>` : `<b>${escapeHTML(l.prod)}</b>`;

            htmlContent += `<tr style="${rowColor}">
                <td data-label="No. Data" style="font-weight:800;">${icon} ${escapeHTML(l.no)}</td>
                <td data-label="Tanggal">${escapeHTML(l.tgl)}</td>
                <td data-label="Keterangan & Rincian">
                    <div style="display: flex; flex-direction: column; align-items: flex-end; width: 100%;">
                        <div style="color: ${isRestock ? 'var(--success)' : 'var(--primary)'}; font-size: 13.5px; text-transform: uppercase; letter-spacing: 0.5px; border-bottom: 1px solid ${isRestock ? 'var(--success)' : 'var(--primary)'}; padding-bottom: 4px; margin-bottom: 2px;">
                            ${judulKeterangan}
                        </div>
                        ${detailItemsHtml}
                    </div>
                </td>
                <td data-label="Jumlah" class="text-right">${qtyText}</td>
                <td data-label="Petugas">${escapeHTML(l.petugas)}</td>
                <td style="display: block; text-align: center; border-top: 1px dashed #cbd5e1; padding: 12px!important; position: static!important; width: 100%;">
                    <button type="button" onclick="hapusLaporanPenggunaan(${realIdx})" style="background: #fee2e2; border: 1px solid #fca5a5; color: #ef4444; padding: 8px 15px; border-radius: 8px; cursor: pointer; display: inline-flex; align-items: center; gap: 8px; transition: 0.2s; font-size: 13px; font-weight: 800; width: auto;" title="Hapus Riwayat">
                        <i class="fas fa-trash-alt"></i> Hapus Data Laporan
                    </button>
                </td>
            </tr>`;
        });
        let totalMasukHtml = Object.keys(rekapMasuk).length > 0 ? Object.keys(rekapMasuk).map(k => `
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; border-bottom: 1px dashed #e2e8f0; padding: 6px 0; font-size: 11px; line-height: 1.4;">
                <span style="flex: 1; text-align: left;">${k}</span>
                <b style="white-space: nowrap; text-align: right;">${Number.isInteger(rekapMasuk[k]) ? rekapMasuk[k] : rekapMasuk[k].toFixed(2)}</b>
            </div>`).join('') : '<div style="color:#a1a1aa; font-style: italic; margin-top:10px; font-size: 11px; text-align: center;">Tidak ada bahan masuk</div>';
        
        let totalKeluarHtml = Object.keys(rekapKeluar).length > 0 ? Object.keys(rekapKeluar).map(k => `
            <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 8px; border-bottom: 1px dashed #e2e8f0; padding: 6px 0; font-size: 11px; line-height: 1.4;">
                <span style="flex: 1; text-align: left;">${k}</span>
                <b style="white-space: nowrap; text-align: right;">${Number.isInteger(rekapKeluar[k]) ? rekapKeluar[k] : rekapKeluar[k].toFixed(2)}</b>
            </div>`).join('') : '<div style="color:#a1a1aa; font-style: italic; margin-top:10px; font-size: 11px; text-align: center;">Tidak ada bahan keluar</div>';

        htmlContent += `
        <tr style="background: transparent; border: none;">
            <td colspan="6" style="padding: 25px 0 0 0;">
                <div style="background: #f8fafc; border-radius: 16px; border: 2px solid var(--primary); padding: 25px 15px; box-shadow: 4px 4px 0 var(--primary);">
                    <div style="text-align: center; margin-bottom: 25px;">
                        <h4 style="margin: 0 0 12px 0; color: var(--primary); font-size: 16px; text-transform: uppercase; letter-spacing: 1px; font-weight: 900;">
                            <i class="fas fa-chart-pie" style="color: var(--secondary);"></i> Ringkasan Bahan
                        </h4>
                        <span style="font-size: 12px; color: #fff; font-weight: 800; background: var(--primary); padding: 6px 18px; border-radius: 20px; letter-spacing: 1px;">
                            TANGGAL: ${filterDate}
                        </span>
                    </div>
                    
                    <div style="display: flex; justify-content: space-between; align-items: flex-start; gap: 10px;">
                        <div style="flex: 1; min-width: 0; background: #fff; padding: 12px 10px; border-radius: 12px; border: 2px solid #22c55e; box-shadow: 2px 2px 0 #22c55e;">
                            <strong style="color: #22c55e; display: flex; align-items: center; justify-content: center; gap: 6px; margin-bottom: 12px; font-size: 11.5px; border-bottom: 2px solid #22c55e; padding-bottom: 8px; text-transform: uppercase;">
                                <i class="fas fa-arrow-down"></i> <span>Masuk</span>
                            </strong>
                            <div style="color: var(--primary);">${totalMasukHtml}</div>
                        </div>

                        <div style="flex: 1; min-width: 0; background: #fff; padding: 12px 10px; border-radius: 12px; border: 2px solid #ef4444; box-shadow: 2px 2px 0 #ef4444;">
                            <strong style="color: #ef4444; display: flex; align-items: center; justify-content: center; gap: 6px; margin-bottom: 12px; font-size: 11.5px; border-bottom: 2px solid #ef4444; padding-bottom: 8px; text-transform: uppercase;">
                                <span>Keluar</span> <i class="fas fa-arrow-up"></i> 
                            </strong>
                            <div style="color: var(--primary);">${totalKeluarHtml}</div>
                        </div>
                    </div>
                </div>
            </td>
        </tr>`;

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
        let tgl = filterDateEl && filterDateEl.value ? filterDateEl.value : (typeof getTanggalLokal === 'function' ? getTanggalLokal().slice(0,10) : "");
        
        let dataHarian = laporanPenggunaan.filter(l => l.tgl === tgl);
        if(dataHarian.length === 0) return showToast("Tidak ada pergerakan bahan tercatat di tanggal ini.", "error");

        let rekapMasuk = {}; let rekapKeluar = {};
        let pdfLines = [];
        const formatNum = (num) => Number.isInteger(num) ? num.toString() : parseFloat(num).toFixed(2);

        pdfLines.push({ t: "[ BAHAN MASUK / RESTOCK ]", align: 'center', bold: true });
        let adaMasuk = false;
        dataHarian.forEach(lap => {
            if (lap.prod === "RESTOCK BAHAN") {
                adaMasuk = true;
                pdfLines.push({ t: `ID: ${lap.no} (${lap.petugas})`, bold: true });
                if (lap.items) {
                    lap.items.forEach(it => {
                        pdfLines.push({ t: `- ${it.prod}`, val: `+ ${formatNum(it.qty)}` });
                        if (!rekapMasuk[it.prod]) rekapMasuk[it.prod] = 0;
                        rekapMasuk[it.prod] += parseFloat(it.qty) || 0;
                    });
                }
            }
        });
        if (!adaMasuk) pdfLines.push({ t: "- Tidak ada data masuk", italic: true });

        pdfLines.push({ t: "----------------------------------------", align: 'center' });
        
        pdfLines.push({ t: "[ BAHAN KELUAR / PRODUKSI ]", align: 'center', bold: true });
        let adaKeluar = false;
        dataHarian.forEach(lap => {
            if (lap.prod !== "RESTOCK BAHAN") {
                adaKeluar = true;
                pdfLines.push({ t: `${lap.no} - ${lap.prod} (${lap.qty} Lyg)`, bold: true });
                if (lap.items) {
                    lap.items.forEach(it => {
                        pdfLines.push({ t: `  * ${it.prod}`, val: `- ${formatNum(it.qty)}` });
                        if (!rekapKeluar[it.prod]) rekapKeluar[it.prod] = 0;
                        rekapKeluar[it.prod] += parseFloat(it.qty) || 0;
                    });
                }
            }
        });
        if (!adaKeluar) pdfLines.push({ t: "- Tidak ada data keluar", italic: true });

        pdfLines.push({ t: "=======================", align: 'center' });
        pdfLines.push({ t: "GRAND TOTAL HARIAN", align: 'center', bold: true });
        pdfLines.push({ t: "=======================", align: 'center' });

        pdfLines.push({ t: "TOTAL BAHAN MASUK:", bold: true });
        let arrMasuk = Object.keys(rekapMasuk);
        if (arrMasuk.length === 0) pdfLines.push({ t: "- Kosong", italic: true });
        arrMasuk.forEach(k => pdfLines.push({ t: `+ ${k}`, val: formatNum(rekapMasuk[k]) }));

        pdfLines.push({ t: "----------------------------------------", align: 'center' });
        
        pdfLines.push({ t: "TOTAL BAHAN KELUAR:", bold: true });
        let arrKeluar = Object.keys(rekapKeluar);
        if (arrKeluar.length === 0) pdfLines.push({ t: "- Kosong", italic: true });
        arrKeluar.forEach(k => pdfLines.push({ t: `- ${k}`, val: formatNum(rekapKeluar[k]) }));
        let ready = await initPdfModules();
        if (!ready) return;

        showLoading('Menyusun PDF Logistik...');
        setTimeout(() => {
            const { jsPDF } = window.jspdf;
            let totalHeight = 45 + (pdfLines.length * 4.5);
            if (totalHeight < 90) totalHeight = 90;

            const doc = new jsPDF('p', 'mm', [58, totalHeight]);
            doc.setFontSize(11); doc.setFont("helvetica", "bold"); 
            doc.text("LOGISTIK & BAHAN BAKU", 29, 10, {align: 'center'});
            doc.setFontSize(9); doc.setFont("helvetica", "normal"); 
            doc.text("Bolu Sakinah", 29, 14, {align: 'center'});
            
            doc.setLineWidth(0.3); doc.setLineDashPattern([1, 1], 0); doc.line(3, 18, 55, 18);

            doc.setFontSize(8.5); 
            doc.text(`Tgl : ${tgl}`, 3, 23); 
            let waktuCetak = new Date().toLocaleTimeString('id-ID', {hour: '2-digit', minute:'2-digit'});
            doc.text(`Jam : ${waktuCetak}`, 3, 27);
            doc.line(3, 30, 55, 30);
            
            let currentY = 35;
            pdfLines.forEach(line => {
                doc.setFontSize(8.5);
                if (line.bold) doc.setFont("helvetica", "bold");
                else if (line.italic) doc.setFont("helvetica", "italic");
                else doc.setFont("helvetica", "normal");

                if (line.align === 'center') {
                    doc.text(line.t, 29, currentY, {align: 'center'});
                } else {
                    let textLeft = line.t;
                    if(textLeft.length > 22) textLeft = textLeft.substring(0,22)+'.';
                    doc.text(textLeft, 3, currentY);
                    if (line.val) {
                        doc.text(line.val, 55, currentY, {align: 'right'});
                    }
                }
                currentY += 4.5;
            });
            
            currentY += 2;
            doc.setLineWidth(0.2); doc.setLineDashPattern([], 0); doc.line(3, currentY, 55, currentY); currentY += 5;
            
            doc.setFontSize(8); doc.setFont("helvetica", "italic");
            doc.text("Sistem Audit - Bolu Sakinah", 29, currentY, {align: 'center'});
            
            doc.save(`AuditBahan_${tgl}.pdf`); 
            hideLoading(); showToast('Laporan Audit Harian Selesai Diunduh!', 'success');
        }, 1000);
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
        
        let bahanDigunakan = []; 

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
                bahanDigunakan.push({
                    prod: `${bObj.nama} (${unitGudang})`,
                    qty: nilaiButuh
                });
            }
        });

        checklistHistory.push(currentChecklistData);
        laporanPenggunaan.push({
            id: "lap_" + Date.now(),
            no: currentChecklistData.no, 
            tgl: currentChecklistData.tgl,
            prod: currentChecklistData.prod,
            qty: currentChecklistData.qty,
            petugas: currentChecklistData.petugas,
            items: bahanDigunakan.length > 0 ? bahanDigunakan : [{ prod: currentChecklistData.prod, qty: currentChecklistData.qty }]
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
