function renderKas() {
        const tbody = document.getElementById('tabel-kas-body'); const summaryDiv = document.getElementById('kas-summary');
        let fMonth = document.getElementById('filter-bulan').value; let fStart = document.getElementById('filter-start').value; let fEnd = document.getElementById('filter-end').value; let fSearch = document.getElementById('filter-search').value.toLowerCase();
        
        let sumKas=0, sumBnk=0, sumBol=0, sumSis=0, sumJml=0;
        let tbodyHtml = ''; 

        let filteredKas = kas.map((k, index) => ({...k, idx: index})).filter(k => {
            let pass = true; if(fMonth && !k.t.startsWith(fMonth)) pass = false; if(fStart && k.t < fStart) pass = false; if(fEnd && k.t > fEnd) pass = false; if(fSearch && !k.k.toLowerCase().includes(fSearch)) pass = false; return pass;
        });
        filteredKas.sort((a, b) => a.t.localeCompare(b.t));

        if (filteredKas.length === 0) { 
            tbodyHtml = `<tr><td colspan="10" class="empty-state"><i class="fas fa-folder-open"></i><br>Tidak ada catatan kas ditemukan.</td></tr>`; 
        } else {
            let lastDate = "";
            filteredKas.forEach((k, displayIndex) => {
                let i = k.idx; let jumlah = k.kas + k.bnk + k.bol + k.sis; sumKas += k.kas; sumBnk += k.bnk; sumBol += k.bol; sumSis += k.sis; sumJml += jumlah;
                if (k.t !== lastDate && !fSearch) {
                    let dateObj = new Date(k.t); let dateStr = isNaN(dateObj) ? k.t : dateObj.toLocaleDateString('id-ID', {day: 'numeric', month: 'long', year: 'numeric'});
                    tbodyHtml += `<tr class="date-group-header"><td colspan="10" style="font-weight: 800; color: var(--primary); padding: 16px; background: var(--accent); border-bottom: 2px solid var(--border);"><i class="fas fa-calendar-day" style="color:var(--primary); margin-right:8px;"></i> ${dateStr}</td></tr>`; 
                    lastDate = k.t;
                }
                tbodyHtml += `<tr><td data-label="No" class="text-center">${displayIndex + 1}</td><td data-label="Tanggal"><input type="date" value="${k.t}" onchange="kas[${i}].t=this.value; renderKas(); saveData();"></td><td data-label="Ket"><input type="text" class="wide" value="${k.k}" placeholder="Keterangan..." onchange="kas[${i}].k=this.value; saveData()"></td><td data-label="Kas(Rp)"><div class="input-group"><span class="input-prefix">Rp</span><input type="number" class="text-right has-prefix" value="${k.kas}" onchange="kas[${i}].kas=validateNumInput(this); renderKas(); saveData();" onfocus="this.select()"></div></td><td data-label="Bank(Rp)"><div class="input-group"><span class="input-prefix">Rp</span><input type="number" class="text-right has-prefix" value="${k.bnk}" onchange="kas[${i}].bnk=validateNumInput(this); renderKas(); saveData();" onfocus="this.select()"></div></td><td data-label="Bolu(Rp)"><div class="input-group"><span class="input-prefix">Rp</span><input type="number" class="text-right has-prefix" value="${k.bol}" onchange="kas[${i}].bol=validateNumInput(this); renderKas(); saveData();" onfocus="this.select()"></div></td><td data-label="Sisa(Rp)"><div class="input-group"><span class="input-prefix">Rp</span><input type="number" class="text-right has-prefix" value="${k.sis}" onchange="kas[${i}].sis=validateNumInput(this); renderKas(); saveData();" onfocus="this.select()"></div></td><td data-label="Jumlah(Rp)" class="auto-value text-right" style="font-size:14.5px;">${rp(jumlah)}</td><td data-label="Selisih(Rp)"><div class="input-group"><span class="input-prefix">Rp</span><input type="number" class="text-right has-prefix" value="${k.sel}" onchange="kas[${i}].sel=validateNumInput(this); saveData()" onfocus="this.select()"></div></td><td data-label="Aksi" class="text-center"><button onclick="hapusKas(${i})" class="btn-danger" style="padding:10px 14px;"><i class="fas fa-trash"></i></button></td></tr>`;
            });
        }
        tbody.innerHTML = tbodyHtml;

        let compareHtml = "";
        if(fMonth) {
            let [y, m] = fMonth.split('-'); let prevDate = new Date(y, parseInt(m)-2, 1); let prevData = getMonthData(prevDate.toISOString().slice(0,7));
            const calcBadge = (curr, prev) => {
                if(prev === 0) return curr > 0 ? '<span class="trend-badge trend-up"><i class="fas fa-arrow-up"></i> 100%</span>' : '<span class="trend-badge trend-neutral">-</span>';
                let diff = ((curr - prev) / Math.abs(prev)) * 100;
                if(diff > 0) return `<span class="trend-badge trend-up"><i class="fas fa-arrow-up"></i> ${Math.abs(diff).toFixed(1)}%</span>`;
                if(diff < 0) return `<span class="trend-badge trend-down"><i class="fas fa-arrow-down"></i> ${Math.abs(diff).toFixed(1)}%</span>`;
                return `<span class="trend-badge trend-neutral">-</span>`;
            };
            compareHtml = `
            <div class="stat-box bg-white"><h3><i class="fas fa-money-bill-wave"></i> Total Kas</h3><h1 style="font-size:24px; color:var(--primary);">${rp(sumKas)}</h1>${calcBadge(sumKas, prevData.sumKas)}</div>
            <div class="stat-box bg-white"><h3><i class="fas fa-university"></i> Total Bank</h3><h1 style="font-size:24px; color:var(--primary);">${rp(sumBnk)}</h1>${calcBadge(sumBnk, prevData.sumBnk)}</div>
            <div class="stat-box bg-white"><h3><i class="fas fa-cookie"></i> Total Bolu</h3><h1 style="font-size:24px; color:var(--primary);">${rp(sumBol)}</h1>${calcBadge(sumBol, prevData.sumBol)}</div>
            <div class="stat-box bg-white"><h3><i class="fas fa-box"></i> Total Sisa</h3><h1 style="font-size:24px; color:var(--primary);">${rp(sumSis)}</h1>${calcBadge(sumSis, prevData.sumSis)}</div>
            <div class="stat-box bg-red"><h3><i class="fas fa-wallet"></i> Grand Total Bulan Ini</h3><h1 style="font-size:24px;">${rp(sumJml)}</h1>${calcBadge(sumJml, prevData.sumJml)}</div>`;
        } else {
            compareHtml = `
            <div class="stat-box bg-white"><h3><i class="fas fa-money-bill-wave"></i> Total Kas</h3><h1 style="font-size:24px; color:var(--primary);">${rp(sumKas)}</h1></div>
            <div class="stat-box bg-white"><h3><i class="fas fa-university"></i> Total Bank</h3><h1 style="font-size:24px; color:var(--primary);">${rp(sumBnk)}</h1></div>
            <div class="stat-box bg-white"><h3><i class="fas fa-cookie"></i> Total Bolu</h3><h1 style="font-size:24px; color:var(--primary);">${rp(sumBol)}</h1></div>
            <div class="stat-box bg-white"><h3><i class="fas fa-box"></i> Total Sisa</h3><h1 style="font-size:24px; color:var(--primary);">${rp(sumSis)}</h1></div>
            <div class="stat-box bg-red"><h3><i class="fas fa-wallet"></i> Grand Total Filter</h3><h1 style="font-size:24px;">${rp(sumJml)}</h1></div>`;
        }
        summaryDiv.innerHTML = compareHtml; updateAnalytics(filteredKas, sumKas, sumBnk, sumBol, sumSis); 
    }
    function hapusKas(index) { 
        confirmDelete("Hapus riwayat kas ini?", () => { 
            let idKasYangDihapus = kas[index].id; 
            kas.splice(index, 1); 
            renderKas(); 
            saveData();
            if(isFirebaseReady) {
                db.collection('kas').doc(idKasYangDihapus).delete();
                delete lastKasHash[idKasYangDihapus];
            }
            logActivity("DELETE", "Menghapus transaksi dari Buku Kas"); 
        }); 
    }
    function getMonthData(monthStr) { let items = kas.filter(k => k.t && k.t.startsWith(monthStr)); let sumKas=0, sumBnk=0, sumBol=0, sumSis=0, sumJml=0; items.forEach(k => { sumKas+=k.kas; sumBnk+=k.bnk; sumBol+=k.bol; sumSis+=k.sis; sumJml+=(k.kas+k.bnk+k.bol+k.sis); }); return { sumKas, sumBnk, sumBol, sumSis, sumJml }; }
    function updateAnalytics(filteredKas, sumKas, sumBnk, sumBol, sumSis) {
        const insightsDiv = document.getElementById('smart-insights-content');
        if(filteredKas.length === 0) { insightsDiv.innerHTML = '<p style="color: var(--primary); font-style: italic; padding: 10px; background:var(--surface); border-radius:10px;">Tidak ada data analitik untuk rentang ini.</p>'; if(cashChartInstance) { cashChartInstance.destroy(); cashChartInstance = null; } return; }

        let maxAmount = -Infinity, maxTransaction = filteredKas[0]; let dailyTotals = {}; let activeCount = {};
        filteredKas.forEach(k => { let total = k.kas + k.bnk + k.bol + k.sis; if(total > maxAmount) { maxAmount = total; maxTransaction = k; } if(!dailyTotals[k.t]) { dailyTotals[k.t] = 0; activeCount[k.t] = 0; } dailyTotals[k.t] += total; activeCount[k.t] += 1; });

        let cats = [{name: 'Kas', val: sumKas}, {name: 'Bank', val: sumBnk}, {name: 'Bolu', val: sumBol}, {name: 'Sisa Bahan', val: sumSis}].sort((a,b) => Math.abs(b.val) - Math.abs(a.val));
        let avgHarian = Object.values(dailyTotals).reduce((a,b)=>a+b,0) / Object.keys(dailyTotals).length;
        let mostActiveDay = Object.keys(activeCount).reduce((a, b) => activeCount[a] > activeCount[b] ? a : b);

        insightsDiv.innerHTML = `<ul class="smart-list" style="list-style:none; padding:0; margin:0;">
            <li style="margin-bottom:12px; background:var(--surface); padding:10px 15px; border-radius:8px; border:1px solid var(--border);"><i class="fas fa-fire" style="color: var(--danger); width:20px;"></i> Puncak transaksi terjadi pada <b>${maxTransaction.t}</b> (${rp(maxAmount)}).</li>
            <li style="margin-bottom:12px; background:var(--surface); padding:10px 15px; border-radius:8px; border:1px solid var(--border);"><i class="fas fa-calendar-check" style="color: var(--secondary); width:20px;"></i> Hari paling aktif: <b>${mostActiveDay}</b> (${activeCount[mostActiveDay]} transaksi).</li>
            <li style="margin-bottom:12px; background:var(--surface); padding:10px 15px; border-radius:8px; border:1px solid var(--border);"><i class="fas fa-trophy" style="color: #f59e0b; width:20px;"></i> Instrumen dominan: <b>${cats[0].name}</b> (${rp(cats[0].val)}).</li>
            <li style="margin-bottom:0; background:var(--surface); padding:10px 15px; border-radius:8px; border:1px solid var(--border);"><i class="fas fa-chart-line" style="color: var(--primary); width:20px;"></i> Rata-rata uang harian: <b>${rp(avgHarian)}</b>.</li></ul>`;

        if (typeof Chart !== 'undefined') {
            const ctx = document.getElementById('cashChart').getContext('2d'); const labels = Object.keys(dailyTotals).sort(); const data = labels.map(l => dailyTotals[l]);
            if(cashChartInstance) { cashChartInstance.data.labels = labels; cashChartInstance.data.datasets[0].data = data; cashChartInstance.update(); } 
            else { cashChartInstance = new Chart(ctx, { type: 'line', data: { labels: labels, datasets: [{ label: 'Pergerakan Kas (Rp)', data: data, borderColor: '#191A23', backgroundColor: '#B9FF66', borderWidth: 3, fill: true, tension: 0, pointBackgroundColor: '#191A23', pointBorderColor: '#fff', pointRadius: 5 }] }, options: { responsive: true, maintainAspectRatio: false, plugins: { legend: { display: false }, tooltip: { callbacks: { label: function(c) { return rp(c.raw); } } } }, scales: { x: { grid: { display: false } }, y: { border: { dash: [4, 4] }, grid: { color: '#e5e5e5' } } } } }); }
        }
    }
    function hitungOwner(skipSave = false) {
    const elJual = document.getElementById('own-penjualan');
    const elGas = document.getElementById('own-gas');
    const elUpah = document.getElementById('own-upah');
    const elRetur = document.getElementById('own-retur');
    
    if (!elJual || !elGas || !elUpah || !elRetur) return;
        ownerBeban.jual = validateNumInput(document.getElementById('own-penjualan')); 
        ownerBeban.gas = validateNumInput(document.getElementById('own-gas')); 
        ownerBeban.upah = validateNumInput(document.getElementById('own-upah')); 
        ownerBeban.retur = validateNumInput(document.getElementById('own-retur'));
        
        let beban = ownerBeban.upah + ownerBeban.gas + ownerBeban.retur; 
        let laba = ownerBeban.jual - totalBelanjaGlobal - beban;
        
        document.getElementById('stat-jual').innerText = rp(ownerBeban.jual); 
        document.getElementById('stat-hpp').innerText = rp(totalBelanjaGlobal); 
        document.getElementById('stat-beban').innerText = rp(beban); 
        document.getElementById('stat-laba').innerText = rp(laba);
        
        let elLaba = document.getElementById('stat-laba');
        elLaba.style.color = laba < 0 ? 'var(--danger)' : 'var(--primary)';
        
        updateDailySummary(); 
        checkSyncStatus(); 
        if (!skipSave) {
            saveData();
        }
    }