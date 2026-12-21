let lastCloudSyncHash = {};
let syncTimer = null;
let _localSaveTimer = null;
let _postLoginLoaded = false;
let _labaLoaded = false;
let _produksiLoaded = false;
let _resepLoaded = false;
let _bahanLoaded = false;
let _pelangganLoaded = false;
let _isSyncingCloud = false;
let _syncQueuedAgain = false;
let _activeSyncPromise = null;
let _activeUnsubs = [];
const _pendingWriteCollections = new Set();

function _canonicalizeData(obj) {
    if (obj === null || typeof obj !== 'object') return obj;
    if (Array.isArray(obj)) return obj.map(_canonicalizeData);
    const keys = Object.keys(obj).sort();
    const result = {};
    for (let i = 0; i < keys.length; i++) {
        result[keys[i]] = _canonicalizeData(obj[keys[i]]);
    }
    return result;
}

function _isPageActive(pageId) {
    const el = document.getElementById(pageId);
    return !!(el && el.classList.contains('active'));
}

function _updateSyncIndicator(key, hasPending) {
    const indicator = document.getElementById('sync-indicator');
    if (!indicator) return;
    if (hasPending) _pendingWriteCollections.add(key);
    else _pendingWriteCollections.delete(key);

    if (_pendingWriteCollections.size > 0) {
        indicator.style.color = "var(--danger)";
        indicator.title = "Data Menunggu Sinkronisasi...";
    } else {
        indicator.style.color = "var(--success)";
        indicator.title = "Semua Data Tersinkron ke Cloud";
    }
}

function monitorSyncStatus() {
    _updateSyncIndicator('_init', false);
}

const _splashStartTime = Date.now();
function tutupSplashScreen() {
    const splash = document.getElementById('app-splash-screen');
    if (!splash || splash.classList.contains('splash-hide')) return;
    // Tahan minimal 1.2 detik agar animasi masuk terasa mulus, tidak berkedip
    const elapsed = Date.now() - _splashStartTime;
    const sisaTunggu = Math.max(0, 1200 - elapsed);
    setTimeout(() => {
        splash.classList.add('splash-hide');
        setTimeout(() => { splash.style.display = 'none'; }, 480);
    }, sisaTunggu);
}
// Pengaman: otomatis tutup maksimal 6 detik jika koneksi sangat lambat
setTimeout(tutupSplashScreen, 6000);

function loadData() {
    const key = typeof STORAGE_KEY !== 'undefined' ? STORAGE_KEY : 'boluSakinahData_CloudV6';
    if (!isFirebaseReady || typeof db === 'undefined') {
        if (localStorage.getItem(key)) { isSafeToSave = true; fallbackLoadLocal(); }
        else { blockAppKritis(); }
        tutupSplashScreen();
        return;
    }

    const statusSplash = document.getElementById('splash-status-text');
    if (statusSplash) statusSplash.innerText = 'Menyinkronkan akses...';

    db.collection('bolu_sakinah').doc('auth_data').get().then((authDoc) => {
        if (authDoc.exists) {
            const d = authDoc.data();
            if (d.daftarUser) daftarUser = d.daftarUser;
            if (d.daftarCabang) daftarCabang = d.daftarCabang;
            if (d.daftarToken) daftarToken = d.daftarToken;
            lastCloudSyncHash["_doc_auth_data"] = JSON.stringify(_canonicalizeData({ daftarUser, daftarCabang, daftarToken }));
        }
        if (daftarUser.length === 0) {
            daftarUser.push({ id: "usr_dev_1", username: "admin", pin: "1234", cabang: "Pusat Tasikmalaya", role: "owner", tgl_daftar: "2026-01-01" });
        }

        cekSesiLogin();
        hideLoading();
        tutupSplashScreen();

        if (typeof sesiAktif !== 'undefined' && sesiAktif) {
            muatDataPascaLogin();
        }
    }).catch((e) => {
        console.error("Gagal memuat auth_data:", e);
        if (localStorage.getItem(key)) {
            isSafeToSave = true;
            fallbackLoadLocal();
            hideLoading();
            showToast("Gagal koneksi ke server. Mode Offline Aktif.", "error");
        } else {
            blockAppKritis();
        }
        tutupSplashScreen();
    });
}

// =========================================================
// TAHAP 2: PASCA-LOGIN (MASTER .get() + 3 LISTENER LIVE 7 HARI)
// =========================================================
window.muatDataPascaLogin = async function(forceRefreshMaster = false) {
    if (!isFirebaseReady || typeof db === 'undefined') return;
    if (_postLoginLoaded && !forceRefreshMaster) return;

    const isOwner = (typeof sesiAktif !== 'undefined' && sesiAktif && sesiAktif.role === 'owner');
    showLoading('Memuat Data Operasional...');

    const now = Date.now();
    const cutoff7Hari = now - (7 * 24 * 60 * 60 * 1000);
    const cutoff30Hari = now - (30 * 24 * 60 * 60 * 1000);
    const emptySnap = { empty: true, forEach: () => {} };

    try {
        // A. Tarik Master Data 1x saja (.get() - 0 Listener)
        const fetchTasks = [
            db.collection('resep_bolu').get().then(s => ({ ok: true, snap: s })).catch(() => ({ ok: false })),
            db.collection('bahan_baku').get().then(s => ({ ok: true, snap: s })).catch(() => ({ ok: false })),
            db.collection('pelanggan').get().then(s => ({ ok: true, snap: s })).catch(() => ({ ok: false })),
            db.collection('bolu_sakinah').doc('produksi').get().then(d => ({ ok: true, doc: d })).catch(() => ({ ok: false })),
            // Khusus Owner: tarik laporan_bahan, buku_keuangan (30 hari), dan laba
            isOwner ? db.collection('laporan_bahan').where('timestamp', '>=', cutoff30Hari).get().catch(() => emptySnap) : Promise.resolve(emptySnap),
            isOwner ? db.collection('buku_keuangan').where('timestamp', '>=', cutoff30Hari).get().catch(() => emptySnap) : Promise.resolve(emptySnap),
            isOwner ? db.collection('bolu_sakinah').doc('laba').get().then(d => ({ ok: true, doc: d })).catch(() => ({ ok: false })) : Promise.resolve({ ok: false })
        ];

        const [resepSnap, bahanSnap, pelangganSnap, prodDoc, laporanSnap, keuanganSnap, labDoc] = await Promise.all(fetchTasks);

        const simpanKoleksi = (koleksi, snap) => {
            const arr = [];
            snap.forEach(doc => {
                const d = doc.data();
                arr.push(d);
                lastCloudSyncHash[koleksi + "_" + d.id] = JSON.stringify(_canonicalizeData(d));
            });
            return arr;
        };

        if (resepSnap && resepSnap.ok) {
            produkBolu = simpanKoleksi('resep_bolu', resepSnap.snap);
            _resepLoaded = true;
        }
        if (bahanSnap && bahanSnap.ok) {
            bahanBaku = simpanKoleksi('bahan_baku', bahanSnap.snap);
            _bahanLoaded = true;
        }
        if (pelangganSnap && pelangganSnap.ok) {
            pelanggan = simpanKoleksi('pelanggan', pelangganSnap.snap);
            _pelangganLoaded = true;
        }

        if (prodDoc && prodDoc.ok) {
            _produksiLoaded = true;
            if (prodDoc.doc.exists) {
                const d = prodDoc.doc.data();
                if (d.daftarSupplier && Array.isArray(d.daftarSupplier)) {
                    window.daftarSupplier = d.daftarSupplier;
                }
                lastCloudSyncHash["_doc_produksi"] = JSON.stringify(_canonicalizeData({ daftarSupplier: window.daftarSupplier || [] }));
            }
        }

        if (isOwner) {
            laporanPenggunaan = simpanKoleksi('laporan_bahan', laporanSnap);
            bukuKeuangan = simpanKoleksi('buku_keuangan', keuanganSnap);
            if (labDoc && labDoc.ok) {
                _labaLoaded = true;
                if (labDoc.doc.exists && labDoc.doc.data().ownerBeban) {
                    ownerBeban = labDoc.doc.data().ownerBeban;
                    lastCloudSyncHash["_doc_laba"] = JSON.stringify(_canonicalizeData({ ownerBeban }));
                }
            }
        }

        // B. Pasang HANYA 3 Listener Live (7 Hari Terakhir) jika belum terpasang
        if (!_postLoginLoaded) {
            const livePromises = [];

            const attachLive7Hari = (koleksi, getArr, setArr, triggerRender) => {
                let resolved = false;
                let isFirst = true;

                const p = new Promise((resolve) => {
                    const unsub = db.collection(koleksi)
                        .where('timestamp', '>=', cutoff7Hari)
                        .onSnapshot({ includeMetadataChanges: true }, (snapshot) => {
                            _updateSyncIndicator(koleksi, snapshot.metadata.hasPendingWrites);

                            if (isFirst) {
                                const fresh = [];
                                snapshot.forEach(doc => {
                                    const d = doc.data();
                                    fresh.push(d);
                                    lastCloudSyncHash[koleksi + "_" + d.id] = JSON.stringify(_canonicalizeData(d));
                                });
                                setArr(fresh);
                                isFirst = false;
                                if (!resolved) { resolved = true; resolve(); }
                                return;
                            }

                            const changes = snapshot.docChanges();
                            if (changes.length === 0) return;

                            const arr = getArr();
                            let adaPerubahan = false;

                            for (let i = 0; i < changes.length; i++) {
                                const change = changes[i];
                                const dataAwan = change.doc.data();
                                const hashKey = koleksi + "_" + dataAwan.id;

                                if (change.type === "removed") {
                                    delete lastCloudSyncHash[hashKey];
                                } else {
                                    lastCloudSyncHash[hashKey] = JSON.stringify(_canonicalizeData(dataAwan));
                                }

                                const idx = arr.findIndex(item => item.id === dataAwan.id);
                                if (change.type === "added" || change.type === "modified") {
                                    if (idx !== -1) arr[idx] = dataAwan;
                                    else arr.push(dataAwan);
                                    adaPerubahan = true;
                                } else if (change.type === "removed" && idx !== -1) {
                                    arr.splice(idx, 1);
                                    adaPerubahan = true;
                                }
                            }

                            if (adaPerubahan && typeof triggerRender === 'function') {
                                triggerRender();
                            }
                        }, (err) => {
                            console.warn(`Listener ${koleksi} error:`, err);
                            if (!resolved) { resolved = true; resolve(); }
                        });

                    _activeUnsubs.push(unsub);
                });

                livePromises.push(p);
            };

            attachLive7Hari('penjualan', () => penjualan, (v) => { penjualan = v; }, () => {
                if (_isPageActive('page-penjualan') && typeof renderPenjualan === 'function') renderPenjualan();
                if (_isPageActive('page-home') && typeof updateHeroWidget === 'function') updateHeroWidget();
            });

            attachLive7Hari('pesanan', () => pesanan, (v) => { pesanan = v; }, () => {
                if (_isPageActive('page-pesanan') && typeof renderPesanan === 'function') renderPesanan();
                if (_isPageActive('page-home') && typeof updateHeroWidget === 'function') updateHeroWidget();
            });

            attachLive7Hari('checklist_produksi', () => checklistHistory, (v) => { checklistHistory = v; }, () => {
                if (_isPageActive('page-checklist') && typeof renderChecklistHistory === 'function') renderChecklistHistory();
                if (_isPageActive('page-home') && typeof updateHeroWidget === 'function') updateHeroWidget();
            });

            await Promise.race([Promise.all(livePromises), new Promise(r => setTimeout(r, 6000))]);
        }

        _postLoginLoaded = true;
        isSafeToSave = true;
        applyLoadedData();
    } catch (e) {
        console.error("Gagal memuat data pasca-login:", e);
        showToast("Sebagian data gagal dimuat, cek koneksi.", "error");
    } finally {
        hideLoading();
    }
};

window.flushPendingSyncSebelumLogout = async function() {
    const adaPendingLokal = !!_localSaveTimer;
    const adaPendingCloud = !!syncTimer;

    if (_localSaveTimer) { clearTimeout(_localSaveTimer); _localSaveTimer = null; }
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }

    if (isSafeToSave && (adaPendingLokal || adaPendingCloud || _activeSyncPromise)) {
        if (adaPendingLokal || adaPendingCloud) saveToLocal();
        if (typeof isFirebaseReady !== 'undefined' && isFirebaseReady && navigator.onLine) {
            const hasil = await Promise.race([
                syncKeCloudSecaraAtomic(),
                new Promise(r => setTimeout(() => r('timeout'), 4000))
            ]);
            if (hasil === false) {
                if (typeof showToast === 'function') showToast("Sinkronisasi ke Cloud gagal. Data terakhir aman tersimpan di perangkat ini.", "error");
                return false;
            }
            if (hasil === 'timeout') {
                if (typeof showToast === 'function') showToast("Sinkronisasi lambat (timeout). Data terakhir aman tersimpan di perangkat ini.", "warning");
                return false;
            }
        } else {
            if (typeof showToast === 'function') showToast("Sedang offline. Perubahan terakhir tersimpan di perangkat ini.", "warning");
            return false;
        }
    }
    return true;
};

window.lepasSemuaListener = function() {
    if (_localSaveTimer) { clearTimeout(_localSaveTimer); _localSaveTimer = null; }
    if (syncTimer) { clearTimeout(syncTimer); syncTimer = null; }

    while (_activeUnsubs.length > 0) {
        const unsub = _activeUnsubs.pop();
        try { if (typeof unsub === 'function') unsub(); } catch (e) {}
    }
    _postLoginLoaded = false;
    _labaLoaded = false;
    _produksiLoaded = false;
    _resepLoaded = false;
    _bahanLoaded = false;
    _pelangganLoaded = false;
    _pendingWriteCollections.clear();

    // Pertahankan hash auth_data agar tidak ditulis ulang saat login kembali
    const authHashLama = lastCloudSyncHash["_doc_auth_data"];
    lastCloudSyncHash = {};
    if (authHashLama) lastCloudSyncHash["_doc_auth_data"] = authHashLama;

    if (typeof penjualan !== 'undefined') penjualan = [];
    if (typeof pesanan !== 'undefined') pesanan = [];
    if (typeof checklistHistory !== 'undefined') checklistHistory = [];
    if (typeof bukuKeuangan !== 'undefined') bukuKeuangan = [];
    if (typeof laporanPenggunaan !== 'undefined') laporanPenggunaan = [];
};

function initAtomicListeners() {
    // Dikelola oleh muatDataPascaLogin()
}

function saveToLocal() {
    const sortByNewest = (arr) => [...arr].sort((a, b) => (b.timestamp || 0) - (a.timestamp || 0));

    const payload = {
        produkBolu,
        bahanBaku,
        pesanan: sortByNewest(pesanan).slice(0, 150),
        kas: sortByNewest(kas).slice(0, 50),
        ownerBeban,
        laporanPenggunaan: sortByNewest(laporanPenggunaan).slice(0, 100),
        checklistHistory: sortByNewest(checklistHistory).slice(0, 100),
        daftarUser,
        daftarCabang,
        daftarToken,
        pelanggan,
        penjualan: sortByNewest(penjualan).slice(0, 150),
        bukuKeuangan: (typeof bukuKeuangan !== 'undefined') ? sortByNewest(bukuKeuangan).slice(0, 300) : []
    };

    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    } catch (e) {
        console.warn("Gagal menyimpan ke localStorage (kuota penuh):", e);
    }
}

function logActivity(action, note) {
    if (!isFirebaseReady) return;
    db.collection('bolu_sakinah_log').add({
        action,
        note,
        timestamp: firebase.firestore.FieldValue.serverTimestamp(),
        user: (typeof sesiAktif !== 'undefined' && sesiAktif) ? sesiAktif.username : "System",
        date: new Date().toISOString()
    }).catch(e => console.warn(e));
}

const LIMIT_DATA = 20;

// Pagination akurat berbasis timestamp terlama (sekaligus catat hash agar tidak ditulis ulang)
async function loadDataPaginated(collectionName, isInitial = true, oldestTimestamp = null) {
    if (!isFirebaseReady || typeof db === 'undefined') return [];

    let query = db.collection(collectionName).orderBy('timestamp', 'desc');
    if (oldestTimestamp && !isInitial) {
        query = query.where('timestamp', '<', oldestTimestamp);
    }
    query = query.limit(LIMIT_DATA);

    try {
        const snapshot = await query.get();
        if (snapshot.docs.length > 0) {
            return snapshot.docs.map(doc => {
                const d = doc.data();
                if (d && d.id) {
                    lastCloudSyncHash[collectionName + "_" + d.id] = JSON.stringify(_canonicalizeData(d));
                }
                return d;
            });
        }
        return [];
    } catch (e) {
        console.warn("Gagal menarik data pagination:", e);
        return [];
    }
}

function fallbackLoadLocal() {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved) {
        try {
            const parsed = JSON.parse(saved);
            if (parsed.produkBolu) produkBolu = parsed.produkBolu;
            if (parsed.bahanBaku) bahanBaku = parsed.bahanBaku;
            if (parsed.pesanan) pesanan = parsed.pesanan;
            if (parsed.kas) kas = parsed.kas;
            if (parsed.ownerBeban) ownerBeban = parsed.ownerBeban;
            if (parsed.laporanPenggunaan) laporanPenggunaan = parsed.laporanPenggunaan;
            if (parsed.checklistHistory) checklistHistory = parsed.checklistHistory;
            if (parsed.daftarUser) daftarUser = parsed.daftarUser;
            if (parsed.daftarCabang) daftarCabang = parsed.daftarCabang;
            if (parsed.daftarToken) daftarToken = parsed.daftarToken;
            if (parsed.pelanggan) pelanggan = parsed.pelanggan;
            if (parsed.penjualan) penjualan = parsed.penjualan;
            if (parsed.bukuKeuangan) bukuKeuangan = parsed.bukuKeuangan;
        } catch (e) {
            console.error("Data load error", e);
        }
    }
    applyLoadedData();
}

window.saveData = function() {
    if (!isSafeToSave) {
        console.warn("DANGER: Blokir penyimpanan aktif karena data lokal rusak.");
        return;
    }
    clearTimeout(_localSaveTimer);
    _localSaveTimer = setTimeout(() => {
        _localSaveTimer = null;
        saveToLocal();
    }, 300);

    if (!navigator.onLine) {
        const indicator = document.getElementById('sync-indicator');
        if (indicator) {
            indicator.style.color = "var(--danger)";
            indicator.title = "Offline (Tersimpan Lokal)";
        }
    }

    if (syncTimer) clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
        syncTimer = null;
        if (typeof isFirebaseReady !== 'undefined' && isFirebaseReady) {
            syncKeCloudSecaraAtomic().then((ok) => {
                _updateSyncIndicator('_sync_failed', ok === false);
                if (ok === false && typeof showToast === 'function') {
                    showToast("Sinkronisasi Cloud tertunda, data tersimpan lokal.", "warning");
                }
            });
        }
    }, 2000);
};

function syncKeCloudSecaraAtomic() {
    if (_isSyncingCloud && _activeSyncPromise) {
        _syncQueuedAgain = true;
        return _activeSyncPromise;
    }
    _isSyncingCloud = true;
    _activeSyncPromise = (async () => {
        let syncOk = true;
        do {
            _syncQueuedAgain = false;
            try {
                const batch = db.batch();
                let writeCount = 0;
                const pendingHashUpdates = {};
                const pendingHashDeletes = [];

                const syncMasterDoc = (hashKey, docRef, payload) => {
                    const str = JSON.stringify(_canonicalizeData(payload));
                    if (lastCloudSyncHash[hashKey] !== str && writeCount < 450) {
                        batch.set(docRef, payload, { merge: true });
                        pendingHashUpdates[hashKey] = str;
                        writeCount++;
                    }
                };
                const isOwnerSync = (typeof sesiAktif !== 'undefined' && sesiAktif && sesiAktif.role === 'owner');

                if (_produksiLoaded) {
                    syncMasterDoc("_doc_produksi", db.collection('bolu_sakinah').doc('produksi'), { daftarSupplier: window.daftarSupplier || [] });
                }
                if (isOwnerSync && _labaLoaded) {
                    syncMasterDoc("_doc_laba", db.collection('bolu_sakinah').doc('laba'), { ownerBeban: ownerBeban });
                }
                if (isOwnerSync) {
                    syncMasterDoc("_doc_auth_data", db.collection('bolu_sakinah').doc('auth_data'), { daftarUser, daftarCabang, daftarToken });
                }

                const prosesBatch = (koleksi, dataArray, allowAutoDelete = false) => {
                    if (!dataArray || !Array.isArray(dataArray)) return;

                    for (let i = 0; i < dataArray.length; i++) {
                        if (dataArray[i] && typeof dataArray[i] === 'object') {
                            if (!dataArray[i].id) dataArray[i].id = "doc_" + Date.now() + Math.random().toString(36).substring(2, 6);
                            if (!dataArray[i].timestamp) dataArray[i].timestamp = Date.now();
                        }
                    }

                    let cleanArr = typeof cleanData === 'function' ? cleanData({ [koleksi]: dataArray })[koleksi] : dataArray;
                    if (!cleanArr) cleanArr = dataArray;

                    const currentIds = new Set();
                    const prefix = koleksi + "_";

                    for (let i = 0; i < cleanArr.length; i++) {
                        const item = cleanArr[i];
                        if (!item.id) item.id = "doc_" + Date.now() + Math.random().toString(36).substring(2, 6);
                        if (!item.timestamp) item.timestamp = Date.now();

                        currentIds.add(item.id);
                        const strData = JSON.stringify(_canonicalizeData(item));
                        const trackerKey = prefix + item.id;

                        if (lastCloudSyncHash[trackerKey] !== strData && writeCount < 450) {
                            batch.set(db.collection(koleksi).doc(item.id), item, { merge: true });
                            pendingHashUpdates[trackerKey] = strData;
                            writeCount++;
                        }
                    }

                    if (allowAutoDelete) {
                        const keys = Object.keys(lastCloudSyncHash);
                        for (let i = 0; i < keys.length; i++) {
                            const trackerKey = keys[i];
                            if (!trackerKey.startsWith(prefix)) continue;

                            const docId = trackerKey.substring(prefix.length);
                            if (!currentIds.has(docId)) {
                                const hashVal = lastCloudSyncHash[trackerKey];
                                if (hashVal && hashVal !== "__not_loaded__" && writeCount < 450) {
                                    batch.delete(db.collection(koleksi).doc(docId));
                                    pendingHashDeletes.push(trackerKey);
                                    writeCount++;
                                }
                            }
                        }
                    }
                };

                // Master data (memuat semua dokumen): boleh auto-delete hanya jika berhasil dimuat
                if (_resepLoaded) prosesBatch('resep_bolu', produkBolu, true);
                if (_bahanLoaded) prosesBatch('bahan_baku', bahanBaku, true);
                if (_pelangganLoaded) prosesBatch('pelanggan', pelanggan, true);

                // Koleksi transaksi (parsial 7/30 hari): DILARANG auto-delete
                prosesBatch('checklist_produksi', checklistHistory, false);
                prosesBatch('pesanan', pesanan, false);
                prosesBatch('penjualan', penjualan, false);

                // Koleksi keuangan khusus Owner
                if (isOwnerSync) {
                    prosesBatch('laporan_bahan', laporanPenggunaan, false);
                    prosesBatch('buku_keuangan', bukuKeuangan, false);
                }

               if (writeCount > 0) {
                    await batch.commit();
                    // Hash baru diupdate setelah commit benar-benar sukses
                    Object.assign(lastCloudSyncHash, pendingHashUpdates);
                    pendingHashDeletes.forEach(k => delete lastCloudSyncHash[k]);
                    console.log(`[Sync Pintar] ${writeCount} Operasi berhasil dieksekusi di Cloud.`);
                    if (writeCount >= 450) _syncQueuedAgain = true;
                }
            } catch (error) {
                syncOk = false;
                console.error("Gagal Sinkronisasi Atomic (akan dicoba ulang pada save berikutnya):", error);
            }
        } while (_syncQueuedAgain);
        _isSyncingCloud = false;
        _activeSyncPromise = null;
        return syncOk;
    })();
    return _activeSyncPromise;
}
