const { createApp, ref, computed, watch, onMounted } = Vue;

createApp({
  setup() {
    // ==================== 懸浮通知系統 (Toast) ====================
    const toasts = ref([]);
    let toastSeq = 0;

    const removeToast = (id) => {
      toasts.value = toasts.value.filter(t => t.id !== id);
    };

    const showToast = (message, type = 'success', duration = 3000) => {
      const id = ++toastSeq;
      toasts.value.push({ id, message, type });
      if (toasts.value.length > 4) {
        toasts.value.shift();
      }
      setTimeout(() => {
        removeToast(id);
      }, duration);
    };

    const toastStyle = (type) => {
      const map = {
        success: 'bg-slate-900/95 text-white border-emerald-500/40',
        error: 'bg-rose-950/95 text-rose-100 border-rose-500/50',
        info: 'bg-slate-900/95 text-slate-100 border-indigo-500/40'
      };
      return map[type] || map.info;
    };

    const toastIcon = (type) => {
      const map = { success: '✅', error: '⚠️', info: 'ℹ️' };
      return map[type] || 'ℹ️';
    };

    // ==================== 登入與權限狀態 ====================
    const isAuthenticated = ref(false);
    const loginPasswordInput = ref('');
    const isLoggingIn = ref(false);
    const loginError = ref('');
    const showEndpointInput = ref(false);

    const activeTab = ref('inventory');
    const mobileMenuOpen = ref(false);
    const showPassword = ref(false);

    const autoSyncEnabled = ref(true);
    let isRemoteUpdating = false;
    let autoSyncTimer = null;

    const defaultTemplates = [
      {
        series: 'UX-01',
        boxName: '蒼龍勇士 1-60A 啟動組',
        parts: [
          { part: '上蓋', name: '蒼龍勇士', ratio: 45, listPrice: 220 },
          { part: '固鎖', name: '1-60', ratio: 20, listPrice: 100 },
          { part: '軸心', name: 'A (Accel)', ratio: 20, listPrice: 120 },
          { part: '發射器', name: '拉條發射器', ratio: 15, listPrice: 80 }
        ]
      },
      {
        series: 'BX-35-04',
        boxName: '魔導神杖 4-70DB',
        parts: [
          { part: '上蓋', name: '魔導神杖', ratio: 50, listPrice: 200 },
          { part: '固鎖', name: '4-70', ratio: 20, listPrice: 80 },
          { part: '軸心', name: 'DB (Disc Ball)', ratio: 30, listPrice: 120 }
        ]
      }
    ];

    const masterData = ref({
      templates: JSON.parse(JSON.stringify(defaultTemplates)),
      versions: ['日版', '港版', '代理版', '台版', '韓版'],
      parts: ['上蓋', '固鎖', '軸心', '發射器', '全新盒', '整組無盒', 'QR碼/簽紙'],
      sources: ['抽抽樂', '夾娃娃機', '門市購買', '批發進貨', '網拍收購', '拆盒自留']
    });

    const items = ref([]);
    const searchQuery = ref('');
    const filterStatus = ref('ALL');
    const filterVersion = ref('');
    const filterPart = ref('');
    const filterSource = ref('');

    // ==================== 檢視模式與進貨單分組折疊狀態 ====================
    const viewMode = ref('flat'); // 'flat' | 'batch'
    const collapsedBatches = ref({});

    const isBatchExpanded = (key) => !collapsedBatches.value[key];
    const toggleBatchExpand = (key) => {
      collapsedBatches.value[key] = !collapsedBatches.value[key];
    };
    const setAllBatchesExpanded = (expand) => {
      if (expand) {
        collapsedBatches.value = {};
      } else {
        const next = {};
        groupedBatches.value.forEach(b => {
          next[b.key] = true;
        });
        collapsedBatches.value = next;
      }
    };

    const sortField = ref('');
    const sortOrder = ref('desc');

    const sortPreset = computed({
      get() {
        return sortField.value ? `${sortField.value}:${sortOrder.value}` : '';
      },
      set(val) {
        if (!val) {
          sortField.value = '';
          sortOrder.value = 'desc';
        } else {
          const [field, order] = val.split(':');
          sortField.value = field;
          sortOrder.value = order;
        }
      }
    });

    const toggleDateSort = (field) => {
      if (sortField.value !== field) {
        sortField.value = field;
        sortOrder.value = 'desc';
      } else if (sortOrder.value === 'desc') {
        sortOrder.value = 'asc';
      } else {
        sortField.value = '';
        sortOrder.value = 'desc';
      }
    };

    const templateSearch = ref('');
    const newOptionText = ref({ source: '', version: '', part: '' });

    const showImportModal = ref(false);
    const pasteRawText = ref('');
    const syncState = ref('local');
    const syncErrorMsg = ref('');
    const lastSyncTime = ref(localStorage.getItem('bey_ims_last_sync') || '');

    const apiConfig = ref({
      endpoint: localStorage.getItem('bey_ims_endpoint') || '',
      token: sessionStorage.getItem('bey_ims_session_token') || ''
    });

    const hasSavedEndpoint = computed(() => Boolean(apiConfig.value.endpoint && apiConfig.value.endpoint.trim() !== ''));

    const formModal = ref({ show: false, isEdit: false, data: {} });
    const bundleModal = ref({
      show: false,
      batchId: '',
      purchaseDate: '',
      series: '',
      version: '',
      source: '',
      totalCost: 0,
      totalListPrice: 0,
      rows: []
    });
    const matchedTemplateName = ref('');

    const batchEditModal = ref({
      show: false,
      batchId: '',
      purchaseDate: '',
      version: '',
      source: '',
      totalCost: 0,
      originalIds: [],
      rows: []
    });

    const templateModal = ref({
      show: false,
      isEdit: false,
      data: { series: '', boxName: '', totalListPrice: 0, parts: [] }
    });

    const sellModal = ref({ show: false, item: null, shipDate: '', soldPrice: 0, actualReceived: 0, buyer: '' });

    const hasWeight = (item) => item.weight !== '' && item.weight !== null && item.weight !== undefined && !isNaN(Number(item.weight));

    const getTodayStr = () => {
      const d = new Date();
      return `${d.getFullYear()}/${String(d.getMonth() + 1).padStart(2, '0')}/${String(d.getDate()).padStart(2, '0')}`;
    };

    const generateBatchId = (dateStr = '') => {
      const clean = normalizeDate(dateStr || getTodayStr()).replace(/\//g, '');
      const datePart = /^\d{8}$/.test(clean) ? clean : getTodayStr().replace(/\//g, '');
      const randPart = String(Math.floor(100 + Math.random() * 900));
      return `PO-${datePart}-${randPart}`;
    };

    const getBatchCount = (batchId) => {
      if (!batchId) return 0;
      return items.value.filter(i => i.batchId === batchId).length;
    };

    const normalizeDate = (val) => {
      if (!val) return '';
      const str = String(val).trim();
      const match = str.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
      if (match) {
        return `${match[1]}/${match[2].padStart(2, '0')}/${match[3].padStart(2, '0')}`;
      }
      if (str.includes('GMT') || /^[A-Za-z]{3}\s+[A-Za-z]{3}\s+\d{1,2}\s+\d{4}/.test(str)) {
        const parsed = new Date(str);
        if (!isNaN(parsed.getTime())) {
          return `${parsed.getFullYear()}/${String(parsed.getMonth() + 1).padStart(2, '0')}/${String(parsed.getDate()).padStart(2, '0')}`;
        }
      }
      return str;
    };

    const cleanItemsList = (list) => {
      if (!Array.isArray(list)) return [];
      return list.map(i => ({
        ...i,
        batchId: String(i.batchId || ''),
        weight: i.weight === '' || i.weight === null || i.weight === undefined ? '' : Number(i.weight),
        purchaseDate: normalizeDate(i.purchaseDate),
        shipDate: normalizeDate(i.shipDate)
      }));
    };

    const mergeMasterData = (incoming) => {
      if (!incoming) return;
      masterData.value = {
        templates: Array.isArray(incoming.templates) && incoming.templates.length ? incoming.templates : masterData.value.templates,
        versions: Array.isArray(incoming.versions) && incoming.versions.length ? incoming.versions : masterData.value.versions,
        parts: Array.isArray(incoming.parts) && incoming.parts.length ? incoming.parts : masterData.value.parts,
        sources: Array.isArray(incoming.sources) && incoming.sources.length ? incoming.sources : masterData.value.sources
      };
    };

    const initDefaultItems = () => {
      isRemoteUpdating = true;
      items.value = [
        {
          id: 'ITEM-001',
          batchId: 'PO-20261120-101',
          purchaseDate: '2026/11/20',
          series: 'UX-19',
          name: '彈丸獅鷲 H',
          version: '港版',
          part: '全新盒',
          weight: '',
          source: '網拍收購',
          cost: 200,
          listPrice: 1000,
          shipDate: '2026/11/23',
          soldPrice: 850,
          actualReceived: 850,
          buyer: '7-11 昌緒'
        }
      ];
      setTimeout(() => { isRemoteUpdating = false; }, 100);
    };

    const loadLocalCache = () => {
      isRemoteUpdating = true;
      const savedMaster = localStorage.getItem('bey_ims_master_data');
      if (savedMaster) mergeMasterData(JSON.parse(savedMaster));

      const savedItems = localStorage.getItem('bey_ims_items');
      if (savedItems) {
        items.value = cleanItemsList(JSON.parse(savedItems));
      } else {
        initDefaultItems();
      }
      setTimeout(() => { isRemoteUpdating = false; }, 100);
    };

    const scheduleAutoSync = () => {
      if (isRemoteUpdating || !isAuthenticated.value || !autoSyncEnabled.value) return;
      if (!apiConfig.value.endpoint || !apiConfig.value.token) return;

      syncState.value = 'syncing';
      if (autoSyncTimer) clearTimeout(autoSyncTimer);
      autoSyncTimer = setTimeout(() => {
        syncToCloud(true);
      }, 800);
    };

    onMounted(async () => {
      localStorage.removeItem('bey_ims_token');
      try {
        const res = await fetch('./config.json');
        if (res.ok) {
          const ext = await res.json();
          isRemoteUpdating = true;
          mergeMasterData(ext);
          setTimeout(() => { isRemoteUpdating = false; }, 100);
        }
      } catch (e) {}

      if (apiConfig.value.endpoint && apiConfig.value.token) {
        loadLocalCache();
        isAuthenticated.value = true;
        pullFromCloud(true);
      } else if (sessionStorage.getItem('bey_ims_offline_mode') === '1') {
        loadLocalCache();
        isAuthenticated.value = true;
      }
    });

    watch(items, (val) => {
      localStorage.setItem('bey_ims_items', JSON.stringify(val));
      scheduleAutoSync();
    }, { deep: true });

    watch(masterData, (val) => {
      localStorage.setItem('bey_ims_master_data', JSON.stringify(val));
      scheduleAutoSync();
    }, { deep: true });

    watch(() => apiConfig.value.endpoint, (val) => localStorage.setItem('bey_ims_endpoint', val));
    watch(() => apiConfig.value.token, (val) => {
      if (val) sessionStorage.setItem('bey_ims_session_token', val);
      else sessionStorage.removeItem('bey_ims_session_token');
    });

    const handleLogin = async () => {
      loginError.value = '';
      const url = (apiConfig.value.endpoint || '').trim();
      const pwd = (loginPasswordInput.value || '').trim();

      if (!url) {
        loginError.value = '請輸入 Google Apps Script Web App URL';
        showEndpointInput.value = true;
        return;
      }
      if (!pwd) {
        loginError.value = '請輸入管理介面密碼';
        return;
      }

      isLoggingIn.value = true;
      try {
        const res = await fetch(url, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ token: pwd, action: 'PULL_ALL', requireAuth: true })
        });
        const data = await res.json();

        if (!data.ok) {
          loginError.value = data.error || '密碼錯誤，無法存取資料庫';
          isLoggingIn.value = false;
          return;
        }

        apiConfig.value.endpoint = url;
        apiConfig.value.token = pwd;
        sessionStorage.setItem('bey_ims_session_token', pwd);
        sessionStorage.removeItem('bey_ims_offline_mode');

        isRemoteUpdating = true;
        if (Array.isArray(data.items)) items.value = cleanItemsList(data.items);
        if (data.masterData) mergeMasterData(data.masterData);
        setTimeout(() => { isRemoteUpdating = false; }, 150);

        syncState.value = 'synced';
        lastSyncTime.value = data.serverTime || `${getTodayStr()} 登入同步`;
        localStorage.setItem('bey_ims_last_sync', lastSyncTime.value);

        loginPasswordInput.value = '';
        isAuthenticated.value = true;
        showToast('登入成功，已載入最新雲端資料');
      } catch (err) {
        loginError.value = '無法連線至資料庫，請確認 Web App URL 是否正確';
        showEndpointInput.value = true;
      } finally {
        isLoggingIn.value = false;
      }
    };

    const enterOfflineDemo = () => {
      loadLocalCache();
      sessionStorage.setItem('bey_ims_offline_mode', '1');
      isAuthenticated.value = true;
      showToast('已進入本地離線測試模式', 'info');
    };

    const logout = () => {
      apiConfig.value.token = '';
      loginPasswordInput.value = '';
      sessionStorage.removeItem('bey_ims_session_token');
      sessionStorage.removeItem('bey_ims_offline_mode');
      isAuthenticated.value = false;
    };

    const ensureAuthReady = () => {
      if (!apiConfig.value.endpoint || !apiConfig.value.token) {
        activeTab.value = 'syncBackup';
        syncErrorMsg.value = '請確認資料庫網址與管理密碼皆已填寫';
        return false;
      }
      return true;
    };

    const pullFromCloud = async (silent = false) => {
      if (!ensureAuthReady()) return;
      syncState.value = 'syncing';
      syncErrorMsg.value = '';
      try {
        const res = await fetch(apiConfig.value.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({ token: apiConfig.value.token, action: 'PULL_ALL', requireAuth: true })
        });
        const data = await res.json();
        if (!data.ok) {
          syncState.value = 'error';
          syncErrorMsg.value = data.error || '讀取失敗';
          showToast(syncErrorMsg.value, 'error', 4500);
          return;
        }
        isRemoteUpdating = true;
        if (Array.isArray(data.items)) items.value = cleanItemsList(data.items);
        if (data.masterData) mergeMasterData(data.masterData);
        setTimeout(() => { isRemoteUpdating = false; }, 150);

        syncState.value = 'synced';
        lastSyncTime.value = data.serverTime || `${getTodayStr()} 同步完成`;
        localStorage.setItem('bey_ims_last_sync', lastSyncTime.value);
        if (!silent) showToast('已從 Google 試算表載入最新資料');
      } catch (err) {
        syncState.value = 'error';
        syncErrorMsg.value = '網路連線異常或網址錯誤';
        showToast(syncErrorMsg.value, 'error', 4500);
      }
    };

    const syncToCloud = async (isAuto = false) => {
      if (!ensureAuthReady()) return;
      syncState.value = 'syncing';
      syncErrorMsg.value = '';
      try {
        const payloadItems = cleanItemsList(items.value);
        const res = await fetch(apiConfig.value.endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            token: apiConfig.value.token,
            action: 'SYNC_ALL',
            items: payloadItems,
            masterData: masterData.value
          })
        });
        const data = await res.json();
        if (!data.ok) {
          syncState.value = 'error';
          syncErrorMsg.value = data.error || '同步失敗';
          showToast(syncErrorMsg.value, 'error', 4500);
          return;
        }
        syncState.value = 'synced';
        lastSyncTime.value = data.serverTime || `${getTodayStr()} 同步完成`;
        localStorage.setItem('bey_ims_last_sync', lastSyncTime.value);
        showToast(isAuto ? '資料已自動同步至雲端' : '資料已同步更新至 Google 試算表', 'success', isAuto ? 2200 : 3000);
      } catch (err) {
        syncState.value = 'error';
        syncErrorMsg.value = '網路連線異常或網址錯誤';
        showToast(syncErrorMsg.value, 'error', 4500);
      }
    };

    // ==================== 拆盒範本查詢輔助函式 ====================
    const resolveTemplateMatch = (tpl, part = '') => {
      if (!tpl) return { name: '', listPrice: 0 };
      if (part === '全新盒' || part === '整組無盒') {
        const totalList = (tpl.parts || []).reduce((s, p) => s + (Number(p.listPrice) || 0), 0);
        return { name: tpl.boxName || '', listPrice: totalList };
      }
      if (part) {
        const exactPart = (tpl.parts || []).find(p => p.part === part);
        if (exactPart) {
          return { name: exactPart.name || '', listPrice: Number(exactPart.listPrice) || 0 };
        }
      }
      const topPart = (tpl.parts || []).find(p => p.part === '上蓋') || (tpl.parts || [])[0];
      return {
        name: topPart ? topPart.name : (tpl.boxName || ''),
        listPrice: topPart ? (Number(topPart.listPrice) || 0) : 0
      };
    };

    // ==================== 整盒拆賣批次新增邏輯 ====================
    const createStandardRows = (baseName = '') => [
      { selected: true, part: '上蓋', name: baseName, weight: '', ratio: 45, cost: 0, listPrice: 0 },
      { selected: true, part: '固鎖', name: '', weight: '', ratio: 20, cost: 0, listPrice: 0 },
      { selected: true, part: '軸心', name: '', weight: '', ratio: 20, cost: 0, listPrice: 0 },
      { selected: true, part: '發射器', name: '拉條發射器', weight: '', ratio: 15, cost: 0, listPrice: 0 }
    ];

    const recalculateBundleCosts = () => {
      const total = Number(bundleModal.value.totalCost) || 0;
      const activeRows = bundleModal.value.rows.filter(r => r.selected);
      if (activeRows.length === 0) {
        bundleModal.value.rows.forEach(r => { if (!r.selected) r.cost = 0; });
        return;
      }

      const ratioSum = activeRows.reduce((s, r) => s + (Number(r.ratio) || 0), 0);
      let allocated = 0;

      activeRows.forEach((row, idx) => {
        if (idx === activeRows.length - 1) {
          row.cost = Math.max(0, total - allocated);
        } else {
          const share = ratioSum > 0
            ? Math.round((total * (Number(row.ratio) || 0)) / ratioSum)
            : Math.round(total / activeRows.length);
          row.cost = share;
          allocated += share;
        }
      });

      bundleModal.value.rows.forEach(r => {
        if (!r.selected) r.cost = 0;
      });
    };

    const recalculateBundleListPrices = () => {
      const total = Number(bundleModal.value.totalListPrice) || 0;
      const activeRows = bundleModal.value.rows.filter(r => r.selected);
      if (activeRows.length === 0) return;

      const ratioSum = activeRows.reduce((s, r) => s + (Number(r.ratio) || 0), 0);
      let allocated = 0;

      activeRows.forEach((row, idx) => {
        if (idx === activeRows.length - 1) {
          row.listPrice = Math.max(0, total - allocated);
        } else {
          const share = ratioSum > 0
            ? Math.round((total * (Number(row.ratio) || 0)) / ratioSum)
            : Math.round(total / activeRows.length);
          row.listPrice = share;
          allocated += share;
        }
      });
    };

    const onBundleRatioChange = () => {
      recalculateBundleCosts();
      if ((Number(bundleModal.value.totalListPrice) || 0) > 0) {
        recalculateBundleListPrices();
      }
    };

    const syncBundleTotalListPrice = () => {
      bundleModal.value.totalListPrice = bundleModal.value.rows
        .filter(r => r.selected)
        .reduce((s, r) => s + (Number(r.listPrice) || 0), 0);
    };

    const onBundleRowSelectChange = () => {
      recalculateBundleCosts();
      syncBundleTotalListPrice();
    };

    const onBundleSeriesChange = () => {
      const s = (bundleModal.value.series || '').trim();
      if (!s) {
        matchedTemplateName.value = '';
        return;
      }
      const tpl = masterData.value.templates.find(t => t.series.toLowerCase() === s.toLowerCase());
      if (tpl) {
        bundleModal.value.series = tpl.series;
        matchedTemplateName.value = tpl.boxName;
        bundleModal.value.rows = tpl.parts.map(p => ({
          selected: true,
          part: p.part,
          name: p.name,
          weight: '',
          ratio: Number(p.ratio) || 0,
          cost: 0,
          listPrice: Number(p.listPrice) || 0
        }));
        syncBundleTotalListPrice();
        recalculateBundleCosts();
        return;
      }

      matchedTemplateName.value = '';
    };

    const resetDefaultBeybladeParts = () => {
      const s = (bundleModal.value.series || '').trim();
      const tpl = masterData.value.templates.find(t => t.series.toLowerCase() === s.toLowerCase());
      const defaultName = tpl ? resolveTemplateMatch(tpl, '上蓋').name : '';
      bundleModal.value.rows = createStandardRows(defaultName);
      recalculateBundleCosts();
      if ((Number(bundleModal.value.totalListPrice) || 0) > 0) {
        recalculateBundleListPrices();
      }
    };

    const addBundleRow = () => {
      bundleModal.value.rows.push({
        selected: true,
        part: masterData.value.parts[0] || '上蓋',
        name: '',
        weight: '',
        ratio: 10,
        cost: 0,
        listPrice: 0
      });
      onBundleRatioChange();
    };

    const removeBundleRow = (idx) => {
      bundleModal.value.rows.splice(idx, 1);
      recalculateBundleCosts();
      syncBundleTotalListPrice();
    };

    const selectedBundleCount = computed(() => bundleModal.value.rows.filter(r => r.selected).length);
    const bundleAllocatedCostSum = computed(() => bundleModal.value.rows.filter(r => r.selected).reduce((s, r) => s + (Number(r.cost) || 0), 0));
    const bundleListPriceSum = computed(() => bundleModal.value.rows.filter(r => r.selected).reduce((s, r) => s + (Number(r.listPrice) || 0), 0));

    const openAddModal = (mode = 'bundle') => {
      const today = getTodayStr();
      const newBatchId = generateBatchId(today);
      if (mode === 'bundle') {
        matchedTemplateName.value = '';
        bundleModal.value = {
          show: true,
          batchId: newBatchId,
          purchaseDate: today,
          series: '',
          version: masterData.value.versions[0] || '',
          source: masterData.value.sources[0] || '',
          totalCost: 0,
          totalListPrice: 0,
          rows: createStandardRows('')
        };
      } else {
        formModal.value = {
          show: true,
          isEdit: false,
          data: {
            id: 'ITEM-' + Date.now().toString().slice(-6),
            batchId: newBatchId,
            purchaseDate: today,
            series: '',
            name: '',
            version: masterData.value.versions[0] || '',
            part: masterData.value.parts[0] || '',
            weight: '',
            source: masterData.value.sources[0] || '',
            cost: 0,
            listPrice: 0,
            shipDate: '',
            soldPrice: '',
            actualReceived: '',
            buyer: ''
          }
        };
      }
    };

    const switchToSingleAdd = () => {
      const keepBatchId = bundleModal.value.batchId;
      bundleModal.value.show = false;
      openAddModal('single');
      if (keepBatchId) formModal.value.data.batchId = keepBatchId;
    };

    const switchToBundleAdd = () => {
      const keepBatchId = formModal.value.data.batchId;
      formModal.value.show = false;
      openAddModal('bundle');
      if (keepBatchId) bundleModal.value.batchId = keepBatchId;
    };

    const saveBundleForm = () => {
      const activeRows = bundleModal.value.rows.filter(r => r.selected);
      if (activeRows.length === 0) return;

      const batchPrefix = Date.now().toString().slice(-5);
      const pDate = normalizeDate(bundleModal.value.purchaseDate);
      const seriesStr = (bundleModal.value.series || '').trim();
      const bId = (bundleModal.value.batchId || generateBatchId(pDate)).trim();

      [...activeRows].reverse().forEach((row, revIdx) => {
        const idx = activeRows.length - revIdx;
        items.value.unshift({
          id: `ITEM-${batchPrefix}-${idx}`,
          batchId: bId,
          purchaseDate: pDate,
          series: seriesStr,
          name: (row.name || '').trim(),
          version: bundleModal.value.version,
          part: row.part,
          weight: row.weight === '' || row.weight === null || isNaN(Number(row.weight)) ? '' : Number(row.weight),
          source: bundleModal.value.source,
          cost: Number(row.cost) || 0,
          listPrice: Number(row.listPrice) || 0,
          shipDate: '',
          soldPrice: '',
          actualReceived: '',
          buyer: ''
        });
      });

      showToast(`已新增進貨單 ${bId}（共 ${activeRows.length} 件）`);
      bundleModal.value.show = false;
    };

    // ==================== 整筆進貨單調整邏輯 ====================
    const openBatchEditModal = (targetItem) => {
      let bId = (targetItem.batchId || '').trim();
      if (!bId) {
        bId = generateBatchId(targetItem.purchaseDate);
        targetItem.batchId = bId;
      }

      const matched = items.value.filter(i => i.batchId === bId);
      const clonedRows = matched.map(i => ({
        ...i,
        isNew: false,
        weight: hasWeight(i) ? Number(i.weight) : ''
      }));

      const totalCost = clonedRows.reduce((s, r) => s + (Number(r.cost) || 0), 0);

      batchEditModal.value = {
        show: true,
        batchId: bId,
        purchaseDate: normalizeDate(targetItem.purchaseDate) || getTodayStr(),
        version: targetItem.version || '',
        source: targetItem.source || '',
        totalCost: totalCost,
        originalIds: matched.map(i => i.id),
        rows: clonedRows
      };
    };

    const addBatchEditRow = () => {
      const firstRow = batchEditModal.value.rows[0];
      batchEditModal.value.rows.push({
        id: 'ITEM-' + Date.now().toString().slice(-6) + '-' + (batchEditModal.value.rows.length + 1),
        batchId: batchEditModal.value.batchId,
        isNew: true,
        purchaseDate: batchEditModal.value.purchaseDate,
        series: firstRow ? firstRow.series : '',
        name: '',
        version: batchEditModal.value.version,
        part: masterData.value.parts[0] || '上蓋',
        weight: '',
        source: batchEditModal.value.source,
        cost: 0,
        listPrice: 0,
        shipDate: '',
        soldPrice: '',
        actualReceived: '',
        buyer: ''
      });
    };

    const removeBatchEditRow = (idx) => {
      batchEditModal.value.rows.splice(idx, 1);
      syncBatchEditTotalCost();
    };

    const onBatchRowSeriesInput = (row) => {
      const s = (row.series || '').trim();
      const tpl = masterData.value.templates.find(t => t.series.toLowerCase() === s.toLowerCase());
      if (tpl) {
        row.series = tpl.series;
        const matched = resolveTemplateMatch(tpl, row.part);
        if (!row.name) row.name = matched.name;
        if (!row.listPrice && matched.listPrice) row.listPrice = matched.listPrice;
      }
    };

    const syncBatchEditTotalCost = () => {
      batchEditModal.value.totalCost = batchEditModal.value.rows.reduce(
        (s, r) => s + (Number(r.cost) || 0),
        0
      );
    };

    const reallocateBatchCost = (mode = 'byListPrice') => {
      const rows = batchEditModal.value.rows;
      if (rows.length === 0) return;

      const total = Number(batchEditModal.value.totalCost) || 0;
      if (mode === 'equal') {
        const base = Math.floor(total / rows.length);
        let allocated = 0;
        rows.forEach((r, idx) => {
          if (idx === rows.length - 1) r.cost = Math.max(0, total - allocated);
          else {
            r.cost = base;
            allocated += base;
          }
        });
        return;
      }

      const listSum = rows.reduce((s, r) => s + (Number(r.listPrice) || 0), 0);
      if (listSum <= 0) {
        reallocateBatchCost('equal');
        return;
      }

      let allocated = 0;
      rows.forEach((r, idx) => {
        if (idx === rows.length - 1) {
          r.cost = Math.max(0, total - allocated);
        } else {
          const share = Math.round((total * (Number(r.listPrice) || 0)) / listSum);
          r.cost = share;
          allocated += share;
        }
      });
    };

    const batchEditCostSum = computed(() => batchEditModal.value.rows.reduce((s, r) => s + (Number(r.cost) || 0), 0));
    const batchEditListPriceSum = computed(() => batchEditModal.value.rows.reduce((s, r) => s + (Number(r.listPrice) || 0), 0));

    const saveBatchEdit = () => {
      const bId = batchEditModal.value.batchId;
      const pDate = normalizeDate(batchEditModal.value.purchaseDate);
      const ver = batchEditModal.value.version;
      const src = batchEditModal.value.source;

      const firstIndex = items.value.findIndex(i => batchEditModal.value.originalIds.includes(i.id));
      const insertAt = firstIndex !== -1 ? firstIndex : 0;

      const cleanedUpdatedRows = batchEditModal.value.rows.map(r => ({
        id: r.id,
        batchId: bId,
        purchaseDate: pDate,
        series: (r.series || '').trim(),
        name: (r.name || '').trim(),
        version: ver,
        part: r.part || '',
        weight: r.weight === '' || r.weight === null || isNaN(Number(r.weight)) ? '' : Number(r.weight),
        source: src,
        cost: Number(r.cost) || 0,
        listPrice: Number(r.listPrice) || 0,
        shipDate: normalizeDate(r.shipDate),
        soldPrice: r.soldPrice === '' || r.soldPrice === null ? '' : Number(r.soldPrice),
        actualReceived: r.actualReceived === '' || r.actualReceived === null ? '' : Number(r.actualReceived),
        buyer: r.buyer || ''
      }));

      const remaining = items.value.filter(i => !batchEditModal.value.originalIds.includes(i.id));
      remaining.splice(insertAt, 0, ...cleanedUpdatedRows);
      items.value = remaining;

      batchEditModal.value.show = false;
      showToast(`進貨單 ${bId} 已更新（共 ${cleanedUpdatedRows.length} 件）`);
    };

    // ==================== 系列拆盒組合範本維護 ====================
    const filteredTemplates = computed(() => {
      const q = templateSearch.value.toLowerCase().trim();
      if (!q) return masterData.value.templates;
      return masterData.value.templates.filter(t =>
        t.series.toLowerCase().includes(q) ||
        (t.boxName || '').toLowerCase().includes(q) ||
        t.parts.some(p => p.name.toLowerCase().includes(q))
      );
    });

    const templatePartOptions = computed(() => {
      const list = [];
      masterData.value.templates.forEach(t => {
        (t.parts || []).forEach((p, idx) => {
          if (p.name) {
            list.push({
              key: `${t.series}-${idx}-${p.name}`,
              series: t.series,
              part: p.part,
              name: p.name,
              listPrice: Number(p.listPrice) || 0
            });
          }
        });
      });
      return list;
    });

    const templateRatioSum = computed(() => {
      return templateModal.value.data.parts.reduce((s, p) => s + (Number(p.ratio) || 0), 0);
    });

    const templateListPriceSum = computed(() => {
      return templateModal.value.data.parts.reduce((s, p) => s + (Number(p.listPrice) || 0), 0);
    });

    const distributeTemplatePrices = () => {
      const total = Number(templateModal.value.data.totalListPrice) || 0;
      const parts = templateModal.value.data.parts;
      if (!parts || parts.length === 0) return;

      const ratioSum = parts.reduce((s, p) => s + (Number(p.ratio) || 0), 0);
      if (ratioSum <= 0) {
        const base = Math.floor(total / parts.length);
        let allocated = 0;
        parts.forEach((p, idx) => {
          if (idx === parts.length - 1) p.listPrice = Math.max(0, total - allocated);
          else {
            p.listPrice = base;
            allocated += base;
          }
        });
        return;
      }

      let lastActiveIdx = parts.length - 1;
      for (let i = parts.length - 1; i >= 0; i--) {
        if ((Number(parts[i].ratio) || 0) > 0) {
          lastActiveIdx = i;
          break;
        }
      }

      let allocated = 0;
      parts.forEach((p, idx) => {
        const r = Number(p.ratio) || 0;
        if (r === 0) {
          p.listPrice = 0;
        } else if (idx === lastActiveIdx) {
          p.listPrice = Math.max(0, total - allocated);
        } else {
          const share = Math.round((total * r) / ratioSum);
          p.listPrice = share;
          allocated += share;
        }
      });
    };

    const syncTemplateTotalFromParts = () => {
      templateModal.value.data.totalListPrice = templateModal.value.data.parts.reduce(
        (s, p) => s + (Number(p.listPrice) || 0),
        0
      );
    };

    const openTemplateModal = (tpl) => {
      if (tpl) {
        const cloned = JSON.parse(JSON.stringify(tpl));
        cloned.totalListPrice = (cloned.parts || []).reduce((s, p) => s + (Number(p.listPrice) || 0), 0);
        templateModal.value = {
          show: true,
          isEdit: true,
          data: cloned
        };
      } else {
        templateModal.value = {
          show: true,
          isEdit: false,
          data: {
            series: '',
            boxName: '',
            totalListPrice: 460,
            parts: [
              { part: '上蓋', name: '', ratio: 45, listPrice: 207 },
              { part: '固鎖', name: '', ratio: 20, listPrice: 92 },
              { part: '軸心', name: '', ratio: 20, listPrice: 92 },
              { part: '發射器', name: '拉條發射器', ratio: 15, listPrice: 69 }
            ]
          }
        };
      }
    };

    const addTemplatePartRow = () => {
      templateModal.value.data.parts.push({
        part: masterData.value.parts[0] || '上蓋',
        name: '',
        ratio: 0,
        listPrice: 0
      });
    };

    const removeTemplatePartRow = (idx) => {
      templateModal.value.data.parts.splice(idx, 1);
      distributeTemplatePrices();
    };

    const saveTemplateForm = () => {
      const payload = {
        series: templateModal.value.data.series.trim(),
        boxName: templateModal.value.data.boxName.trim(),
        parts: templateModal.value.data.parts.map(p => ({
          part: p.part,
          name: p.name.trim(),
          ratio: Number(p.ratio) || 0,
          listPrice: Number(p.listPrice) || 0
        }))
      };

      const idx = masterData.value.templates.findIndex(t => t.series.toLowerCase() === payload.series.toLowerCase());
      if (idx !== -1) {
        masterData.value.templates[idx] = payload;
      } else {
        masterData.value.templates.unshift(payload);
      }
      templateModal.value.show = false;
    };

    const deleteTemplate = (series) => {
      if (confirm(`確定要刪除「${series}」的拆盒範本嗎？`)) {
        masterData.value.templates = masterData.value.templates.filter(t => t.series !== series);
      }
    };

    // ==================== 單品拆盒範本自動連動與選單維護 ====================
    const onSeriesInput = () => {
      const s = (formModal.value.data.series || '').trim();
      const tpl = masterData.value.templates.find(t => t.series.toLowerCase() === s.toLowerCase());
      if (tpl) {
        formModal.value.data.series = tpl.series;
        const matched = resolveTemplateMatch(tpl, formModal.value.data.part);
        formModal.value.data.name = matched.name;
        if (!formModal.value.isEdit && matched.listPrice) {
          formModal.value.data.listPrice = matched.listPrice;
        }
      }
    };

    const onSinglePartChange = () => {
      if (formModal.value.isEdit) return;
      const s = (formModal.value.data.series || '').trim();
      const tpl = masterData.value.templates.find(t => t.series.toLowerCase() === s.toLowerCase());
      if (tpl) {
        const matched = resolveTemplateMatch(tpl, formModal.value.data.part);
        if (matched.name) formModal.value.data.name = matched.name;
        if (matched.listPrice) formModal.value.data.listPrice = matched.listPrice;
      }
    };

    const onNameInput = () => {
      const n = (formModal.value.data.name || '').trim().toLowerCase();
      if (!n) return;

      const boxMatch = masterData.value.templates.find(t => (t.boxName || '').toLowerCase() === n);
      if (boxMatch) {
        formModal.value.data.series = boxMatch.series;
        formModal.value.data.name = boxMatch.boxName;
        return;
      }

      for (const t of masterData.value.templates) {
        const partMatch = (t.parts || []).find(p => (p.name || '').toLowerCase() === n);
        if (partMatch) {
          formModal.value.data.series = t.series;
          formModal.value.data.name = partMatch.name;
          if (partMatch.part) formModal.value.data.part = partMatch.part;
          if (!formModal.value.isEdit && partMatch.listPrice) {
            formModal.value.data.listPrice = Number(partMatch.listPrice) || 0;
          }
          break;
        }
      }
    };

    const addOption = (field, text) => {
      const val = (text || '').trim();
      if (!val) return;
      if (!masterData.value[field].includes(val)) masterData.value[field].push(val);
      if (field === 'sources') newOptionText.value.source = '';
      if (field === 'versions') newOptionText.value.version = '';
      if (field === 'parts') newOptionText.value.part = '';
    };

    const removeOption = (field, idx) => masterData.value[field].splice(idx, 1);

    // ==================== 進銷存業務邏輯 ====================
    const isSold = (item) => Boolean((item.shipDate && item.shipDate.trim() !== '') || (item.actualReceived !== '' && item.actualReceived !== null));
    const calcProfit = (item) => isSold(item) ? ((Number(item.actualReceived) || 0) - (Number(item.cost) || 0)) : 0;

    const kpi = computed(() => {
      let inStockCost = 0, inStockCount = 0, inStockListValue = 0;
      let totalReceived = 0, totalSoldPrice = 0, soldCount = 0, soldCost = 0, totalCost = 0;

      items.value.forEach(item => {
        const cost = Number(item.cost) || 0;
        totalCost += cost;
        if (isSold(item)) {
          soldCount++;
          soldCost += cost;
          totalSoldPrice += Number(item.soldPrice) || 0;
          totalReceived += Number(item.actualReceived) || 0;
        } else {
          inStockCount++;
          inStockCost += cost;
          inStockListValue += Number(item.listPrice) || 0;
        }
      });

      const realizedProfit = totalReceived - soldCost;
      const profitMargin = totalReceived > 0 ? ((realizedProfit / totalReceived) * 100).toFixed(1) : '0.0';
      return {
        inStockCost, inStockCount, inStockListValue,
        totalReceived, totalSoldPrice, soldCount, soldCost,
        realizedProfit, profitMargin, totalCost, netCashFlow: totalReceived - totalCost
      };
    });

    const allVersions = computed(() => [...new Set([...masterData.value.versions, ...items.value.map(i => i.version).filter(Boolean)])]);
    const allParts = computed(() => [...new Set([...masterData.value.parts, ...items.value.map(i => i.part).filter(Boolean)])]);
    const allSources = computed(() => [...new Set([...masterData.value.sources, ...items.value.map(i => i.source).filter(Boolean)])]);

    const filteredItems = computed(() => {
      const list = items.value.filter(item => {
        if (filterStatus.value === 'IN_STOCK' && isSold(item)) return false;
        if (filterStatus.value === 'SOLD' && !isSold(item)) return false;
        if (filterVersion.value && item.version !== filterVersion.value) return false;
        if (filterPart.value && item.part !== filterPart.value) return false;
        if (filterSource.value && item.source !== filterSource.value) return false;

        const q = searchQuery.value.toLowerCase().trim();
        if (q) {
          const weightStr = hasWeight(item) ? `${item.weight}g ${item.weight}` : '';
          const target = `${item.batchId || ''} ${normalizeDate(item.purchaseDate)} ${normalizeDate(item.shipDate)} ${item.series} ${item.name} ${item.version} ${item.part} ${weightStr} ${item.source} ${item.buyer}`.toLowerCase();
          if (!target.includes(q)) return false;
        }
        return true;
      });

      if (!sortField.value) return list;

      return [...list].sort((a, b) => {
        const valA = normalizeDate(a[sortField.value]);
        const valB = normalizeDate(b[sortField.value]);

        if (!valA && !valB) return 0;
        if (!valA) return 1;
        if (!valB) return -1;

        return sortOrder.value === 'asc'
          ? valA.localeCompare(valB)
          : valB.localeCompare(valA);
      });
    });

    // ==================== 依進貨單分組統計計算 ====================
    const groupedBatches = computed(() => {
      const map = new Map();

      filteredItems.value.forEach(item => {
        const bId = (item.batchId || '').trim();
        const key = bId || '__UNASSIGNED__';
        if (!map.has(key)) {
          map.set(key, {
            key,
            batchId: bId,
            isUnassigned: !bId,
            items: []
          });
        }
        map.get(key).items.push(item);
      });

      const batches = Array.from(map.values()).map(group => {
        let totalCost = 0;
        let totalListPrice = 0;
        let totalReceived = 0;
        let soldCount = 0;
        const seriesSet = new Set();
        const versionsSet = new Set();
        const sourcesSet = new Set();
        let purchaseDate = '';

        group.items.forEach(item => {
          totalCost += Number(item.cost) || 0;
          totalListPrice += Number(item.listPrice) || 0;
          if (item.series) seriesSet.add(item.series);
          if (item.version) versionsSet.add(item.version);
          if (item.source) sourcesSet.add(item.source);
          if (!purchaseDate && item.purchaseDate) {
            purchaseDate = normalizeDate(item.purchaseDate);
          }
          if (isSold(item)) {
            soldCount++;
            totalReceived += Number(item.actualReceived) || 0;
          }
        });

        const totalCount = group.items.length;
        const inStockCount = totalCount - soldCount;
        const netBalance = totalReceived - totalCost;
        const rawRecoveryPct = totalCost > 0
          ? Math.round((totalReceived / totalCost) * 100)
          : (totalReceived > 0 ? 100 : 0);
        const progressBarWidth = Math.min(100, Math.max(0, rawRecoveryPct));
        const isBreakEven = totalReceived >= totalCost;

        return {
          ...group,
          purchaseDate,
          seriesList: Array.from(seriesSet),
          version: Array.from(versionsSet).join(' / '),
          source: Array.from(sourcesSet).join(' / '),
          totalCount,
          soldCount,
          inStockCount,
          totalCost,
          totalListPrice,
          totalReceived,
          netBalance,
          rawRecoveryPct,
          progressBarWidth,
          isBreakEven
        };
      });

      if (sortField.value === 'purchaseDate') {
        batches.sort((a, b) => {
          const valA = a.purchaseDate || '';
          const valB = b.purchaseDate || '';
          if (!valA && !valB) return 0;
          if (!valA) return 1;
          if (!valB) return -1;
          return sortOrder.value === 'asc'
            ? valA.localeCompare(valB)
            : valB.localeCompare(valA);
        });
      }

      return batches;
    });

    const openEditModal = (item) => {
      formModal.value = {
        show: true,
        isEdit: true,
        data: {
          ...item,
          batchId: item.batchId || '',
          weight: hasWeight(item) ? Number(item.weight) : '',
          purchaseDate: normalizeDate(item.purchaseDate),
          shipDate: normalizeDate(item.shipDate)
        }
      };
    };

    const syncReceivedIfEmpty = () => {
      if (formModal.value.data.actualReceived === '' || formModal.value.data.actualReceived === null) {
        formModal.value.data.actualReceived = formModal.value.data.soldPrice;
      }
    };

    const clearShipInfo = () => {
      formModal.value.data.shipDate = '';
      formModal.value.data.soldPrice = '';
      formModal.value.data.actualReceived = '';
      formModal.value.data.buyer = '';
    };

    const saveForm = () => {
      const payload = { ...formModal.value.data };
      payload.purchaseDate = normalizeDate(payload.purchaseDate);
      payload.shipDate = normalizeDate(payload.shipDate);
      payload.series = (payload.series || '').trim();
      payload.name = (payload.name || '').trim();
      payload.batchId = (payload.batchId || '').trim() || generateBatchId(payload.purchaseDate);
      payload.weight = payload.weight === '' || payload.weight === null || isNaN(Number(payload.weight)) ? '' : Number(payload.weight);

      if (formModal.value.isEdit) {
        const idx = items.value.findIndex(i => i.id === payload.id);
        if (idx !== -1) items.value[idx] = payload;
      } else {
        items.value.unshift(payload);
        showToast(`已新增進貨單 ${payload.batchId}`);
      }
      formModal.value.show = false;
    };

    const openSellModal = (item) => {
      sellModal.value = {
        show: true,
        item,
        shipDate: getTodayStr(),
        soldPrice: item.listPrice || 0,
        actualReceived: item.listPrice || 0,
        buyer: ''
      };
    };

    const submitQuickSell = () => {
      const target = items.value.find(i => i.id === sellModal.value.item.id);
      if (target) {
        target.shipDate = normalizeDate(sellModal.value.shipDate);
        target.soldPrice = sellModal.value.soldPrice;
        target.actualReceived = sellModal.value.actualReceived;
        target.buyer = sellModal.value.buyer;
      }
      sellModal.value.show = false;
    };

    const deleteItem = (id) => {
      if (confirm('確定要刪除此筆紀錄嗎？')) items.value = items.value.filter(i => i.id !== id);
    };

    const parseAndImportTSV = () => {
      const lines = pasteRawText.value.split(/\r?\n/).filter(line => line.trim() !== '');
      if (lines.length === 0) return;

      let addedCount = 0;
      const impBatchId = generateBatchId(getTodayStr());
      lines.forEach((line, idx) => {
        const cols = line.split('\t').map(c => c.trim());
        if (cols[1] === '系列' && cols[2] === '品項') return;

        if (cols[1] || cols[2]) {
          const isNewWithWeight = cols.length >= 14 || (cols[5] === '' || !isNaN(Number(cols[5])));
          if (isNewWithWeight && cols.length >= 13) {
            const hasSpacer = cols[9] === '' && cols.length >= 11;
            const offset = hasSpacer ? 10 : 9;
            items.value.unshift({
              id: `IMP-${Date.now().toString().slice(-5)}-${idx}`,
              batchId: impBatchId,
              purchaseDate: normalizeDate(cols[0]),
              series: cols[1] || '',
              name: cols[2] || '',
              version: cols[3] || '',
              part: cols[4] || '',
              weight: cols[5] !== '' && !isNaN(Number(cols[5])) ? Number(cols[5]) : '',
              source: cols[6] || '',
              cost: Number(cols[7]) || 0,
              listPrice: Number(cols[8]) || 0,
              shipDate: normalizeDate(cols[offset]),
              soldPrice: cols[offset + 1] !== undefined && cols[offset + 1] !== '' ? Number(cols[offset + 1]) : '',
              actualReceived: cols[offset + 2] !== undefined && cols[offset + 2] !== '' ? Number(cols[offset + 2]) : '',
              buyer: cols[offset + 3] || ''
            });
          } else {
            const hasSpacer = cols.length >= 13 || (cols[8] === '' && cols.length >= 10);
            const offset = hasSpacer ? 9 : 8;
            items.value.unshift({
              id: `IMP-${Date.now().toString().slice(-5)}-${idx}`,
              batchId: impBatchId,
              purchaseDate: normalizeDate(cols[0]),
              series: cols[1] || '',
              name: cols[2] || '',
              version: cols[3] || '',
              part: cols[4] || '',
              weight: '',
              source: cols[5] || '',
              cost: Number(cols[6]) || 0,
              listPrice: Number(cols[7]) || 0,
              shipDate: normalizeDate(cols[offset]),
              soldPrice: cols[offset + 1] !== undefined && cols[offset + 1] !== '' ? Number(cols[offset + 1]) : '',
              actualReceived: cols[offset + 2] !== undefined && cols[offset + 2] !== '' ? Number(cols[offset + 2]) : '',
              buyer: cols[offset + 3] || ''
            });
          }
          addedCount++;
        }
      });

      showToast(`已成功匯入 ${addedCount} 筆資料（進貨編號 ${impBatchId}）`);
      pasteRawText.value = '';
      showImportModal.value = false;
    };

    const exportTSV = async () => {
      const header = ['進貨日期', '系列', '品項', '版本', '部位', '重量(g)', '來源', '進價', '標價', '', '出貨日期', '售價', '實收', '買家', '系統編號', '進貨編號'].join('\t');
      const rows = items.value.map(i => [
        normalizeDate(i.purchaseDate), i.series, i.name, i.version, i.part, hasWeight(i) ? i.weight : '', i.source || '', i.cost, i.listPrice,
        '',
        normalizeDate(i.shipDate), i.soldPrice, i.actualReceived, i.buyer, i.id || '', i.batchId || ''
      ].join('\t'));

      const tsvContent = [header, ...rows].join('\n');
      try {
        await navigator.clipboard.writeText(tsvContent);
        showToast('已複製為試算表格式，可直接貼上');
      } catch (e) {
        downloadFile('\uFEFF' + tsvContent, `inventory_${getTodayStr().replace(/\//g, '')}.tsv`, 'text/tab-separated-values;charset=utf-8;');
        showToast('已下載 TSV 檔案', 'info');
      }
    };

    const syncStatus = computed(() => {
      const map = {
        local: { text: '本地模式', color: 'bg-slate-700 text-slate-300' },
        syncing: { text: '自動同步中...', color: 'bg-amber-500/20 text-amber-300' },
        synced: { text: '✓ 雲端已即時同步', color: 'bg-emerald-500/20 text-emerald-300' },
        error: { text: '同步失敗', color: 'bg-rose-500/20 text-rose-300' }
      };
      return map[syncState.value];
    });

    const headerBadgeClass = computed(() => {
      const map = {
        local: 'bg-slate-200 text-slate-700',
        syncing: 'bg-amber-100 text-amber-800',
        synced: 'bg-emerald-100 text-emerald-800',
        error: 'bg-rose-100 text-rose-800'
      };
      return map[syncState.value];
    });

    const downloadFile = (content, filename, mime) => {
      const blob = new Blob([content], { type: mime });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = filename;
      a.click();
    };

    const exportConfigJSON = () => {
      downloadFile(JSON.stringify(masterData.value, null, 2), 'config.json', 'application/json');
      showToast('已下載 config.json');
    };

    const exportFullJSON = () => {
      downloadFile(JSON.stringify({ items: cleanItemsList(items.value), masterData: masterData.value }, null, 2), `ims_backup_${getTodayStr().replace(/\//g, '')}.json`, 'application/json');
      showToast('已下載完整 JSON 備份檔');
    };

    const importFullJSON = (e) => {
      const file = e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = (ev) => {
        try {
          const parsed = JSON.parse(ev.target.result);
          if (parsed.items) items.value = cleanItemsList(parsed.items);
          if (parsed.masterData) mergeMasterData(parsed.masterData);
          showToast('備份還原成功');
        } catch (err) {
          showToast('JSON 檔案格式錯誤', 'error');
        }
      };
      reader.readAsText(file);
    };

    const resetDemo = () => {
      if (confirm('確定恢復為預設範例資料？')) initDefaultItems();
    };

    const formatNum = (n) => Number(n || 0).toLocaleString('zh-TW');

    return {
      toasts, removeToast, toastStyle, toastIcon,
      isAuthenticated, loginPasswordInput, isLoggingIn, loginError, showEndpointInput, hasSavedEndpoint,
      handleLogin, enterOfflineDemo, logout,
      activeTab, mobileMenuOpen, showPassword, autoSyncEnabled,
      masterData, items,
      searchQuery, filterStatus, filterVersion, filterPart, filterSource,
      viewMode, collapsedBatches, isBatchExpanded, toggleBatchExpand, setAllBatchesExpanded, groupedBatches,
      sortField, sortOrder, sortPreset, toggleDateSort,
      templateSearch, filteredTemplates, templatePartOptions, newOptionText,
      showImportModal, pasteRawText, apiConfig, syncState, syncStatus, headerBadgeClass, syncErrorMsg, lastSyncTime,
      formModal, bundleModal, matchedTemplateName, batchEditModal, templateModal, templateRatioSum, templateListPriceSum, sellModal,
      kpi, allVersions, allParts, allSources, filteredItems,
      hasWeight, normalizeDate, getBatchCount, pullFromCloud, syncToCloud,
      recalculateBundleCosts, recalculateBundleListPrices, onBundleRatioChange, syncBundleTotalListPrice, onBundleRowSelectChange,
      onBundleSeriesChange, resetDefaultBeybladeParts, addBundleRow, removeBundleRow,
      selectedBundleCount, bundleAllocatedCostSum, bundleListPriceSum,
      openAddModal, switchToSingleAdd, switchToBundleAdd, saveBundleForm,
      openBatchEditModal, addBatchEditRow, removeBatchEditRow, onBatchRowSeriesInput, syncBatchEditTotalCost, reallocateBatchCost,
      batchEditCostSum, batchEditListPriceSum, saveBatchEdit,
      openTemplateModal, addTemplatePartRow, removeTemplatePartRow, distributeTemplatePrices, syncTemplateTotalFromParts, saveTemplateForm, deleteTemplate,
      onSeriesInput, onSinglePartChange, onNameInput, addOption, removeOption,
      isSold, calcProfit, openEditModal, syncReceivedIfEmpty,
      clearShipInfo, saveForm, openSellModal, submitQuickSell, deleteItem,
      parseAndImportTSV, exportTSV, exportConfigJSON, exportFullJSON, importFullJSON, resetDemo, formatNum
    };
  }
}).mount('#app');