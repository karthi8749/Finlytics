// Spendings Tracker - Full Application Logic
// Handles Data State, LocalStorage, Chart.js Visuals, PWA, Filters & Budget

(function () {
  'use strict';

  // --- Constants & Categories ---
  const STORAGE_KEY_EXPENSES = 'spendings_tracker_items_v1';
  const STORAGE_KEY_BUDGET = 'spendings_tracker_monthly_budget_v1';
  const STORAGE_KEY_THEME = 'spendings_tracker_theme_v1';

  const STORAGE_KEY_CUSTOM_CATS = 'finlytics_custom_categories_v1';

  // Default Categories
  const DEFAULT_CATEGORIES = {
    'Food & Dining': { color: '#f97316', icon: '🍔' },
    'Groceries': { color: '#10b981', icon: '🛒' },
    'Travel & Fuel': { color: '#3b82f6', icon: '🚗' },
    'Bills & Utilities': { color: '#8b5cf6', icon: '⚡' },
    'Shopping': { color: '#ec4899', icon: '🛍️' },
    'Entertainment': { color: '#eab308', icon: '🎬' },
    'Health': { color: '#06b6d4', icon: '💊' },
    'Others': { color: '#64748b', icon: '📦' }
  };

  let CATEGORY_REGISTRY = { ...DEFAULT_CATEGORIES };

  function loadCategories() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_CUSTOM_CATS);
      if (raw) {
        const custom = JSON.parse(raw);
        CATEGORY_REGISTRY = { ...DEFAULT_CATEGORIES, ...custom };
      }
    } catch (e) {
      console.warn('Failed to load custom categories', e);
    }
  }

  function saveCategories() {
    localStorage.setItem(STORAGE_KEY_CUSTOM_CATS, JSON.stringify(CATEGORY_REGISTRY));
  }

  // Accessor helpers
  const CATEGORY_COLORS = new Proxy({}, {
    get(target, prop) {
      return CATEGORY_REGISTRY[prop] ? CATEGORY_REGISTRY[prop].color : '#64748b';
    }
  });

  const CATEGORY_ICONS = new Proxy({}, {
    get(target, prop) {
      return CATEGORY_REGISTRY[prop] ? CATEGORY_REGISTRY[prop].icon : '🏷️';
    }
  });

  const DEFAULT_SAMPLE_DATA = [
    { id: 'exp_1', title: 'Groceries Supermarket', amount: 3450.00, category: 'Groceries', paymentMode: 'UPI', date: '2026-10-02', notes: 'Monthly essentials' },
    { id: 'exp_2', title: 'Shell Petrol Bunk', amount: 1800.00, category: 'Travel & Fuel', paymentMode: 'Credit Card', date: '2026-10-04', notes: 'Car tank full' },
    { id: 'exp_3', title: 'Swiggy Dinner', amount: 620.00, category: 'Food & Dining', paymentMode: 'UPI', date: '2026-10-05', notes: 'Weekend meal' },
    { id: 'exp_4', title: 'Electricity Bill TNEB', amount: 2150.00, category: 'Bills & Utilities', paymentMode: 'NetBanking', date: '2026-10-07', notes: 'Bi-monthly power' },
    { id: 'exp_5', title: 'Amazon Clothes & Shoes', amount: 4200.00, category: 'Shopping', paymentMode: 'Credit Card', date: '2026-10-08', notes: 'Festival sale' },
    { id: 'exp_6', title: 'Movie Tickets & Popcorn', amount: 950.00, category: 'Entertainment', paymentMode: 'UPI', date: '2026-10-10', notes: 'PVR multiplex' },
    { id: 'exp_7', title: 'Pharmacy Apollo Meds', amount: 740.00, category: 'Health', paymentMode: 'UPI', date: '2026-10-11', notes: 'Routine check' },
    { id: 'exp_8', title: 'Cafe Coffee Day', amount: 380.00, category: 'Food & Dining', paymentMode: 'Cash', date: '2026-10-11', notes: 'Team meetup' },
    // September sample for month comparison
    { id: 'exp_9', title: 'BigBasket Monthly', amount: 4800.00, category: 'Groceries', paymentMode: 'UPI', date: '2026-09-05', notes: 'Sept Grocery' },
    { id: 'exp_10', title: 'Wi-Fi Fiber Internet', amount: 1178.00, category: 'Bills & Utilities', paymentMode: 'UPI', date: '2026-09-10', notes: 'Airtel Broadband' },
    { id: 'exp_11', title: 'Fuel Car', amount: 2000.00, category: 'Travel & Fuel', paymentMode: 'UPI', date: '2026-09-18', notes: 'Sept Fuel' }
  ];

  // --- State ---
  const STORAGE_KEY_EXCLUDE_BILLS = 'finlytics_exclude_bills_v1';
  const STORAGE_KEY_SALARY_CYCLE = 'finlytics_salary_cycle_v1';

  let expenses = [];
  let monthlyBudget = 35000; // Default ₹35,000 target
  let excludeFixedBills = localStorage.getItem(STORAGE_KEY_EXCLUDE_BILLS) !== 'false'; // default true: exclude bills & rent from daily avg & projection
  let salaryCycleStartDay = parseInt(localStorage.getItem(STORAGE_KEY_SALARY_CYCLE) || '26', 10); // default 26th
  let selectedDateFrom = ''; // 'YYYY-MM-DD' or ''
  let selectedDateTo = ''; // 'YYYY-MM-DD' or ''
  let selectedCategory = 'all';
  let searchQuery = '';
  let deferredPrompt = null;

  // Chart Instances
  let donutChart = null;
  let lineTrendChart = null;
  let paymentBarChart = null;
  let monthlyBarChart = null;
  let smallLeakChart = null;

  // --- DOM Elements ---
  const kpiTotalSpent = document.getElementById('kpiTotalSpent');
  const kpiExpenseCount = document.getElementById('kpiExpenseCount');
  const kpiRemainingBudget = document.getElementById('kpiRemainingBudget');
  const budgetProgressBar = document.getElementById('budgetProgressBar');
  const kpiBudgetMessage = document.getElementById('kpiBudgetMessage');
  const kpiDailyAvg = document.getElementById('kpiDailyAvg');
  const kpiProjectedTotal = document.getElementById('kpiProjectedTotal');
  const toggleExcludeFixedBillsBtn = document.getElementById('toggleExcludeFixedBillsBtn');
  const excludeBillsBadgeText = document.getElementById('excludeBillsBadgeText');
  const excludeBillsSwitchTrack = document.getElementById('excludeBillsSwitchTrack');
  const excludeBillsSwitchKnob = document.getElementById('excludeBillsSwitchKnob');
  const kpiGrossAvgSubtext = document.getElementById('kpiGrossAvgSubtext');
  const todaySpendProgressBar = document.getElementById('todaySpendProgressBar');
  const todaySpentText = document.getElementById('todaySpentText');
  const todayRemainingText = document.getElementById('todayRemainingText');
  const kpiTopCategory = document.getElementById('kpiTopCategory');
  const kpiTopCategoryAmount = document.getElementById('kpiTopCategoryAmount');
  const peakDayLabel = document.getElementById('peakDayLabel');
  const categoryChartTotal = document.getElementById('categoryChartTotal');

  // Date Range Filter Elements
  const filterFromDate = document.getElementById('filterFromDate');
  const filterToDate = document.getElementById('filterToDate');
  const clearDateRangeBtn = document.getElementById('clearDateRangeBtn');
  const datePresetQuickBtn = document.getElementById('datePresetQuickBtn');
  const datePresetsMenu = document.getElementById('datePresetsMenu');

  const moreMenuBtn = document.getElementById('moreMenuBtn');
  const moreMenuDropdown = document.getElementById('moreMenuDropdown');
  const searchInput = document.getElementById('searchInput');
  const categoryFilterPills = document.getElementById('categoryFilterPills');

  const expenseTableBody = document.getElementById('expenseTableBody');
  const mobileExpenseCardList = document.getElementById('mobileExpenseCardList');
  const emptyState = document.getElementById('emptyState');
  const tableItemCount = document.getElementById('tableItemCount');

  // Modals
  const expenseModal = document.getElementById('expenseModal');
  const openAddModalBtn = document.getElementById('openAddModalBtn');
  const closeModalBtn = document.getElementById('closeModalBtn');
  const cancelModalBtn = document.getElementById('cancelModalBtn');
  const expenseForm = document.getElementById('expenseForm');
  const modalTitle = document.getElementById('modalTitle');
  const expenseIdInput = document.getElementById('expenseId');
  const formAmount = document.getElementById('formAmount');
  const formTitle = document.getElementById('formTitle');
  const formCategory = document.getElementById('formCategory');
  const formPaymentMode = document.getElementById('formPaymentMode');
  const formDate = document.getElementById('formDate');
  const formNotes = document.getElementById('formNotes');

  const budgetModal = document.getElementById('budgetModal');
  const setBudgetOption = document.getElementById('setBudgetOption');
  const closeBudgetModalBtn = document.getElementById('closeBudgetModalBtn');
  const cancelBudgetBtn = document.getElementById('cancelBudgetBtn');
  const saveBudgetBtn = document.getElementById('saveBudgetBtn');
  const budgetInput = document.getElementById('budgetInput');
  const salaryCycleStartDayInput = document.getElementById('salaryCycleStartDayInput');

  const exportCsvOption = document.getElementById('exportCsvOption');
  const backupJsonOption = document.getElementById('backupJsonOption');
  const restoreJsonInput = document.getElementById('restoreJsonInput');
  const themeToggleBtn = document.getElementById('themeToggleBtn');
  const themeIconSun = document.getElementById('themeIconSun');
  const themeIconMoon = document.getElementById('themeIconMoon');
  const installAppOption = document.getElementById('installAppOption');

  // Import Bank Statement Elements
  const openImportModalBtn = document.getElementById('openImportModalBtn');
  const menuImportStatementBtn = document.getElementById('menuImportStatementBtn');
  const importModal = document.getElementById('importModal');
  const closeImportModalBtn = document.getElementById('closeImportModalBtn');
  const cancelImportBtn = document.getElementById('cancelImportBtn');
  const confirmImportBtn = document.getElementById('confirmImportBtn');
  const dropzoneContainer = document.getElementById('dropzoneContainer');
  const bankStatementFileInput = document.getElementById('bankStatementFileInput');
  const importStatusBanner = document.getElementById('importStatusBanner');
  const importStatusText = document.getElementById('importStatusText');
  const detectedBankTag = document.getElementById('detectedBankTag');
  const importPreviewContainer = document.getElementById('importPreviewContainer');
  const importPreviewTableBody = document.getElementById('importPreviewTableBody');
  const parsedDebitCount = document.getElementById('parsedDebitCount');
  const parsedTotalAmount = document.getElementById('parsedTotalAmount');

  let parsedExpensesToImport = [];

  // --- Helper: Format Currency (INR) ---
  function formatINR(val) {
    const num = Number(val) || 0;
    return '₹' + num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  }

  function formatCompactINR(val) {
    const num = Number(val) || 0;
    if (num >= 10000000) return '₹' + (num / 10000000).toFixed(2) + ' Cr';
    if (num >= 100000) return '₹' + (num / 100000).toFixed(2) + ' L';
    if (num >= 1000) return '₹' + (num / 1000).toFixed(1) + ' k';
    return '₹' + num.toFixed(0);
  }

  function formatDate(dStr) {
    if (!dStr) return '-';
    try {
      const parts = dStr.split('-');
      if (parts.length === 3) {
        const d = new Date(parts[0], parts[1] - 1, parts[2]);
        return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      }
      return dStr;
    } catch (e) {
      return dStr;
    }
  }

  // --- Initialize State ---
  function loadData() {
    try {
      const stored = localStorage.getItem(STORAGE_KEY_EXPENSES);
      if (stored) {
        expenses = JSON.parse(stored);

        // Master dictionary of verified full UPI narrations from statement
        const FULL_STATEMENT_REFS = {
          "624550290711": "UPI/CR/624550290711/S ABDUL /HDFC/abdulrazik/UPI",
          "613344702349": "UPI/CR/613344702349/KARTHIKE/ CNRB/8925167668/Sent",
          "661109666452": "UPI/DR/661109666452/PRABAKA R/KVBL/962653329@/UPI",
          "625000509375": "UPI/DR/625000509375/sbipmopa/ SBIP/sbipmopad./UPI",
          "215270449970": "UPI/CR/215270449970/KARTHIKE/ CNRB/8925167668/Sent",
          "625261993867": "UPI/DR/625261993867/PRABAKA R/KVBL/962653329@/UPI",
          "661885194962": "UPI/DR/661885194962/HYGREVA R/YESB/paytmqr6bt/UPI",
          "625301370066": "UPI/DR/625301370066/Sip N Go/YESB/q882481359/UPI",
          "661979076110": "UPI/DR/661979076110/HYGREVA R/YESB/paytmqr6bt/UPI",
          "314410333659": "UPI/CR/314410333659/KARTHIKE/ CNRB/8925167668/Sent",
          "650467807718": "UPI/DR/650467807718/IRCTC Ti/UTIB/pinelabs.1/Pay",
          "662055371202": "UPI/DR/662055371202/MURALI D/YESB/paytmqr6t9/UPI",
          "662107939985": "UPI/DR/662107939985/dhanasek/ IOBA/dhanasekar/UPI",
          "625684957127": "UPI/DR/625684957127/Susila P/YESB/paytmqr5ym/UPI",
          "662220650278": "UPI/DR/662220650278/HYGREVA R/YESB/paytmqr6bt/UPI",
          "614072365922": "UPI/CR/614072365922/KARTHIKE/ CNRB/8925167668/Sent",
          "662306084913": "UPI/DR/662306084913/PRABAKA R/KVBL/962653329@/UPI",
          "662409905256": "UPI/DR/662409905256/HYGREVA R/YESB/paytmqr6bt/UPI",
          "626089016377": "UPI/CR/626089016377/VIDHYA N/ICIC/vidhyanith/UPI",
          "662689719627": "UPI/CR/662689719627/JOE SACH/HDFC/joesachin1/UPI",
          "662763360596": "UPI/DR/662763360596/RAJA SHA/AIRP/rajashakir/Paym",
          "614478938888": "UPI/CR/614478938888/KARTHIKE/ CNRB/8925167668/Sent",
          "626390676912": "UPI/DR/626390676912/PRABAKA R/KVBL/962653329@/UPI",
          "216496342148": "UPI/CR/216496342148/KARTHIKE/CNRB/8925167668/Sent",
          "315626989405": "UPI/CR/315626989405/KARTHIKE/ CNRB/8925167668/Sent",
          "663660767328": "UPI/DR/663660767328/Indian R/SBIN/railsbiupi/UPI",
          "663661276826": "UPI/DR/663661276826/Mrs RIMA/CBIN/7970359560/UPI",
          "663606394863": "UPI/DR/663606394863/KANAGA R/UTIB/gpay-11256/UPI",
          "663617294258": "UPI/DR/663617294258/Vasantha/ YESB/q532636719/UPI",
          "663646006869": "UPI/DR/663646006869/sbipmopa/SBIP/sbipmopad./UPI",
          "627173257039": "UPI/CR/627173257039/KARTHIKE/ HDFC/8925167668/UPI",
          "663708363083": "UPI/DR/663708363083/VIDHYA N/ICIC/vidhyanith/UPI",
          "663708163353": "UPI/DR/663708163353/JOE SACH/CNRB/joesachin1/UPI",
          "663705865309": "UPI/DR/663705865309/S ABDUL /HDFC/abdulrazik/UPI",
          "627173530896": "UPI/CR/627173530896/KARTHIKE/ HDFC/8925167668/UPI",
          "663751699934": "UPI/DR/663751699934/JOE SACH/CNRB/joesachin1/UPI",
          "627244393979": "UPI/DR/627244393979/BOTTLE L/UTIB/pinelabs.1/UPI",
          "627262533760": "UPI/DR/627262533760/BOTTLE L/INDB/bottlelabt/UPII",
          "663858216553": "UPI/DR/663858216553/NELLAI A/YESB/paytm.s2f5/UPI",
          "627236749575": "UPI/DR/627236749575/Thesmart q1/AIRP/thesmartq1/UP",
          "627256372683": "UPI/DR/627256372683/HYGREVA R/YESB/paytmqr6bt/UPI",
          "627293284653": "UPI/DR/627293284653/Meesai H/YESB/q838447303/UPI",
          "663805343921": "UPI/DR/663805343921/GODWIN L/HDFC/godwinlasa/UPI",
          "663951502009": "UPI/DR/663951502009/Thesmart q1/AIRP/thesmartq1/UP",
          "663904276744": "UPI/DR/663904276744/Mr Mohammed/YESB/paytmqr6ng/UPI",
          "663940785779": "UPI/DR/663940785779/HungerBox/YESB/paytm-8774/UPI",
          "663955398910": "UPI/DR/663955398910/18457 Ap/YESB/paytm.d195/UPI",
          "663902855506": "UPI/DR/663902855506/Thesmart q1/AIRP/thesmartq1/UP",
          "663921557852": "UPI/DR/663921557852/Allu Dur/YESB/paytm.s1iw/UPI",
          "663984669080": "UPI/DR/663984669080/SWEETY H/YESB/q728991431/UPI",
          "663979246860": "UPI/DR/663979246860/KALA FRUITS/YESB/q900014425/UPI",
          "627335144120": "UPI/DR/627335144120/Reeta/YESB/paytm.s1ee/UPI"
        };

        // One-time auto migration: Clean raw bank titles, restore complete multi-line narration, strip trailing -- and fix categorization
        let migrated = false;
        expenses.forEach(e => {
          if (!e.notes) e.notes = e.title;

          // Check if this expense has an associated 10-12 digit UPI reference
          const textToSearch = (e.notes + ' ' + (e.title || ''));
          const refMatch = textToSearch.match(/\b(6\d{11}|2\d{11}|3\d{11})\b/);
          if (refMatch && FULL_STATEMENT_REFS[refMatch[1]]) {
            const fullNarration = FULL_STATEMENT_REFS[refMatch[1]];
            if (e.notes !== fullNarration) {
              e.notes = fullNarration;
              migrated = true;
            }
            const fullTitle = cleanMerchantTitle(fullNarration);
            if (fullTitle && e.title !== fullTitle) {
              e.title = fullTitle;
              migrated = true;
            }
          }

          // Strip trailing dash placeholders from notes e.g. " - -" or " --" or " -"
          if (e.notes) {
            const cleanNotes = e.notes.replace(/\s*-\s*-+\s*$/g, '').trim();
            if (cleanNotes !== e.notes) {
              e.notes = cleanNotes;
              migrated = true;
            }
          }

          // Strip 'Paid to ' prefix from title if present
          if (e.title && /^paid\s+to\s+/i.test(e.title)) {
            e.title = e.title.replace(/^paid\s+to\s+/i, '').replace(/\s+UPI:.*$/i, '').trim();
            migrated = true;
          }

          // Strip footer disclaimers from notes
          if (e.notes && /note:\s*this statement reflects/i.test(e.notes)) {
            e.notes = e.notes.replace(/\s*note:\s*this statement reflects.*$/i, '').trim();
            migrated = true;
          }

          // Clean merchant title using raw notes or existing title
          const cleaned = cleanMerchantTitle(e.notes || e.title);
          if (cleaned && cleaned !== e.title && cleaned.length >= 2) {
            e.title = cleaned;
            migrated = true;
          }

          // Also auto-fix category if currently Others
          if (e.category === 'Others') {
            const reCat = categorizeTransaction(e.notes || e.title);
            if (reCat !== 'Others') {
              e.category = reCat;
              migrated = true;
            }
          }
        });
        if (migrated) {
          saveData();
          console.log('⚡ Finlytics auto-cleaned existing transactions and categorization!');
        }

      } else {
        expenses = [...DEFAULT_SAMPLE_DATA];
        saveData();
      }

      const storedBudget = localStorage.getItem(STORAGE_KEY_BUDGET);
      if (storedBudget) {
        monthlyBudget = Number(storedBudget) || 35000;
      }

      const storedCycle = localStorage.getItem(STORAGE_KEY_SALARY_CYCLE);
      if (storedCycle) {
        salaryCycleStartDay = parseInt(storedCycle, 10) || 26;
      }

      const storedExcludeBills = localStorage.getItem(STORAGE_KEY_EXCLUDE_BILLS);
      if (storedExcludeBills !== null) {
        excludeFixedBills = storedExcludeBills !== 'false';
      }
    } catch (e) {
      console.error('Failed to load data:', e);
      expenses = [...DEFAULT_SAMPLE_DATA];
    }
  }

  function saveData() {
    try {
      localStorage.setItem(STORAGE_KEY_EXPENSES, JSON.stringify(expenses));
    } catch (e) {
      console.error('Failed to save expenses:', e);
    }
  }

  function saveBudget() {
    try {
      localStorage.setItem(STORAGE_KEY_BUDGET, monthlyBudget.toString());
      localStorage.setItem(STORAGE_KEY_SALARY_CYCLE, salaryCycleStartDay.toString());
      localStorage.setItem(STORAGE_KEY_EXCLUDE_BILLS, excludeFixedBills.toString());
    } catch (e) {
      console.error('Failed to save budget settings:', e);
    }
  }

  // Helper: check if transaction is fixed rent or bills (one-time monthly commitments)
  function isFixedBillOrRent(item) {
    if (!item) return false;
    const cat = (item.category || '').toLowerCase().trim();
    if (cat.includes('rent') || cat.includes('bills & utilities') || cat.includes('bill') || cat.includes('utility') || cat === 'housing') return true;
    const text = `${item.title || ''} ${item.notes || ''}`.toLowerCase();
    const keywords = [
      'rent', 'house rent', 'room rent', 'pg rent', 'flat rent',
      'bill', 'bills', 'electricity', 'tneb', 'bescom', 'eb bill', 'power bill',
      'broadband', 'wifi', 'internet', 'fiber', 'airtel', 'jio fiber', 'act fibernet',
      'gas cylinder', 'lpg', 'indane', 'hp gas', 'bharat gas', 'gas bill',
      'maintenance', 'water bill', 'dth', 'tata sky', 'recharge', 'mobile bill'
    ];
    return keywords.some(k => text.includes(k));
  }

  // Helper: Format date range for UI
  function formatCycleLabel(startStr, endStr) {
    try {
      const s = new Date(startStr);
      const e = new Date(endStr);
      const sDay = s.getDate();
      const sMon = s.toLocaleDateString('en-IN', { month: 'short' });
      const eDay = e.getDate();
      const eMon = e.toLocaleDateString('en-IN', { month: 'short' });
      const yr = e.getFullYear();
      return `${sDay} ${sMon} – ${eDay} ${eMon} ${yr}`;
    } catch (err) {
      return `${startStr} to ${endStr}`;
    }
  }

  // --- Render Date Presets (Quick Range Picker) ---
  function renderDatePresetsMenu() {
    if (!datePresetsMenu) return;
    datePresetsMenu.innerHTML = '';

    const today = new Date();
    const toISO = (d) => {
      const year = d.getFullYear();
      const month = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${year}-${month}-${day}`;
    };

    const presets = [];

    // 1. All Dates
    presets.push({
      label: 'All Dates (Full History)',
      from: '',
      to: '',
      icon: 'layers'
    });

    // 2. This Month (Calendar 1st to End)
    const curYear = today.getFullYear();
    const curMonth = today.getMonth();
    const firstDayMonth = new Date(curYear, curMonth, 1);
    const lastDayMonth = new Date(curYear, curMonth + 1, 0);
    presets.push({
      label: `This Month (${today.toLocaleDateString('en-IN', { month: 'short' })})`,
      from: toISO(firstDayMonth),
      to: toISO(lastDayMonth),
      icon: 'calendar'
    });

    // 3. Current Salary Cycle (26th to 25th)
    const cycleDay = salaryCycleStartDay || 26;
    let salStart, salEnd;
    if (today.getDate() >= cycleDay) {
      salStart = new Date(curYear, curMonth, cycleDay);
      salEnd = new Date(curYear, curMonth + 1, cycleDay - 1);
    } else {
      salStart = new Date(curYear, curMonth - 1, cycleDay);
      salEnd = new Date(curYear, curMonth, cycleDay - 1);
    }
    presets.push({
      label: `Current Salary Cycle (${cycleDay}th)`,
      sub: formatCycleLabel(toISO(salStart), toISO(salEnd)),
      from: toISO(salStart),
      to: toISO(salEnd),
      icon: 'briefcase'
    });

    // 4. Previous Salary Cycle
    let prevSalStart, prevSalEnd;
    if (today.getDate() >= cycleDay) {
      prevSalStart = new Date(curYear, curMonth - 1, cycleDay);
      prevSalEnd = new Date(curYear, curMonth, cycleDay - 1);
    } else {
      prevSalStart = new Date(curYear, curMonth - 2, cycleDay);
      prevSalEnd = new Date(curYear, curMonth - 1, cycleDay - 1);
    }
    presets.push({
      label: `Previous Salary Cycle (${cycleDay}th)`,
      sub: formatCycleLabel(toISO(prevSalStart), toISO(prevSalEnd)),
      from: toISO(prevSalStart),
      to: toISO(prevSalEnd),
      icon: 'history'
    });

    // 5. Last 30 Days
    const last30 = new Date(today);
    last30.setDate(last30.getDate() - 30);
    presets.push({
      label: 'Last 30 Days',
      from: toISO(last30),
      to: toISO(today),
      icon: 'clock'
    });

    // 6. Last 7 Days
    const last7 = new Date(today);
    last7.setDate(last7.getDate() - 7);
    presets.push({
      label: 'Last 7 Days',
      from: toISO(last7),
      to: toISO(today),
      icon: 'zap'
    });

    presets.forEach(p => {
      const isCurrent = (selectedDateFrom === p.from && selectedDateTo === p.to);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `w-full text-left px-3 py-2 hover:bg-slate-100 dark:hover:bg-slate-700/60 rounded-lg flex items-center justify-between transition ${isCurrent ? 'bg-emerald-500/10 text-emerald-400 font-bold' : 'text-slate-700 dark:text-slate-200'}`;
      btn.innerHTML = `
        <div class="min-w-0 pr-2">
          <div class="truncate flex items-center gap-1.5">
            <i data-lucide="${p.icon || 'calendar'}" class="w-3.5 h-3.5 text-emerald-400 shrink-0"></i>
            <span>${p.label}</span>
          </div>
          ${p.sub ? `<div class="text-[10px] text-slate-400 ml-5 font-normal">${p.sub}</div>` : ''}
        </div>
        ${isCurrent ? '<i data-lucide="check" class="w-3.5 h-3.5 text-emerald-400 shrink-0"></i>' : ''}
      `;

      btn.onclick = () => {
        selectedDateFrom = p.from;
        selectedDateTo = p.to;
        if (filterFromDate) filterFromDate.value = p.from;
        if (filterToDate) filterToDate.value = p.to;
        datePresetsMenu.classList.add('hidden');
        refreshView();
      };
      datePresetsMenu.appendChild(btn);
    });

    if (window.lucide) lucide.createIcons();
  }

  // --- Filter Logic ---
  function getFilteredExpenses() {
    return expenses.filter((item) => {
      // Date Range Filter (From & To)
      if (selectedDateFrom && item.date && item.date < selectedDateFrom) {
        return false;
      }
      if (selectedDateTo && item.date && item.date > selectedDateTo) {
        return false;
      }

      // Category Filter
      if (selectedCategory !== 'all') {
        if (item.category !== selectedCategory) return false;
      }
      // Search Query
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase();
        const matchTitle = (item.title || '').toLowerCase().includes(q);
        const matchNotes = (item.notes || '').toLowerCase().includes(q);
        const matchCat = (item.category || '').toLowerCase().includes(q);
        const matchMode = (item.paymentMode || '').toLowerCase().includes(q);
        if (!matchTitle && !matchNotes && !matchCat && !matchMode) return false;
      }
      return true;
    }).sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  // --- Update Dashboard KPIs ---
  function updateKPIs(filteredList) {
    const totalSpent = filteredList.reduce((acc, cur) => acc + (Number(cur.amount) || 0), 0);
    const count = filteredList.length;

    kpiTotalSpent.textContent = formatINR(totalSpent);
    kpiExpenseCount.textContent = `${count} transaction${count === 1 ? '' : 's'}`;

    // Budget Calculations
    const targetBudget = monthlyBudget;
    const remaining = targetBudget - totalSpent;
    const pctUsed = targetBudget > 0 ? (totalSpent / targetBudget) * 100 : 0;

    if (remaining >= 0) {
      kpiRemainingBudget.textContent = formatINR(remaining);
      kpiRemainingBudget.className = 'text-xl sm:text-2xl lg:text-3xl font-extrabold mono text-emerald-500';
      budgetProgressBar.className = 'bg-emerald-500 h-full transition-all duration-500';
    } else {
      kpiRemainingBudget.textContent = '-' + formatINR(Math.abs(remaining));
      kpiRemainingBudget.className = 'text-xl sm:text-2xl lg:text-3xl font-extrabold mono text-rose-500';
      budgetProgressBar.className = 'bg-rose-500 h-full transition-all duration-500';
    }

    budgetProgressBar.style.width = Math.min(100, Math.max(0, pctUsed)) + '%';
    if (kpiBudgetMessage) {
      kpiBudgetMessage.innerHTML = `
        <span class="truncate">Limit: ${formatINR(targetBudget)}</span>
        <span class="${pctUsed > 100 ? 'text-rose-500 font-bold' : 'text-slate-300 font-semibold'} shrink-0">${pctUsed.toFixed(1)}%</span>
      `;
    }

    // Calculate Fixed Rent & Bills in this filtered list
    let fixedBillsAmount = 0;
    filteredList.forEach(e => {
      if (isFixedBillOrRent(e)) {
        fixedBillsAmount += Number(e.amount) || 0;
      }
    });

    const netSpent = Math.max(0, totalSpent - (excludeFixedBills ? fixedBillsAmount : 0));

    // Daily Average & Projected Spend
    let daysInPeriod = 30;
    let daysPassed = 1;
    const now = new Date();
    const todayISO = now.toISOString().split('T')[0];

    if (selectedDateFrom && selectedDateTo) {
      const sDate = new Date(selectedDateFrom);
      const eDate = new Date(selectedDateTo);
      daysInPeriod = Math.max(1, Math.round((eDate - sDate) / (1000 * 60 * 60 * 24)) + 1);

      if (todayISO < selectedDateFrom) {
        daysPassed = 1;
      } else if (todayISO > selectedDateTo) {
        daysPassed = daysInPeriod;
      } else {
        daysPassed = Math.max(1, Math.round((now - sDate) / (1000 * 60 * 60 * 24)) + 1);
      }
    } else if (selectedDateFrom && !selectedDateTo) {
      const sDate = new Date(selectedDateFrom);
      daysPassed = Math.max(1, Math.round((now - sDate) / (1000 * 60 * 60 * 24)) + 1);
      daysInPeriod = daysPassed;
    } else if (!selectedDateFrom && selectedDateTo) {
      daysPassed = 30;
      daysInPeriod = 30;
    } else {
      // All Dates
      const dates = filteredList.map(e => new Date(e.date)).filter(d => !isNaN(d));
      if (dates.length >= 2) {
        const minD = new Date(Math.min(...dates));
        const maxD = new Date(Math.max(...dates));
        const diffDays = Math.max(1, Math.round((maxD - minD) / (1000 * 60 * 60 * 24)));
        daysPassed = diffDays;
        daysInPeriod = diffDays;
      } else {
        daysPassed = 1;
        daysInPeriod = 1;
      }
    }

    const netDailyAvg = count > 0 ? (netSpent / daysPassed) : 0;
    const grossDailyAvg = count > 0 ? (totalSpent / daysPassed) : 0;
    const dailyAvg = netDailyAvg;

    kpiDailyAvg.textContent = formatINR(netDailyAvg);
    const projected = netDailyAvg * daysInPeriod;
    if (excludeFixedBills && fixedBillsAmount > 0) {
      kpiProjectedTotal.innerHTML = `<span>Projected: <strong class="text-slate-200 mono">${formatINR(projected)}</strong> <span class="text-[9px] text-slate-400 font-normal">(excl. bills)</span></span>`;
    } else {
      kpiProjectedTotal.innerHTML = `<span>Projected: <strong class="text-slate-200 mono">${formatINR(projected)}</strong></span>`;
    }

    // --- Today's Live Spend & Remaining Allowance Tracking ---
    // Calculate total spend made specifically today (e.g. morning + afternoon expenses)
    let todaySpent = 0;
    filteredList.forEach(item => {
      if (item.date === todayISO) {
        if (!excludeFixedBills || !isFixedBillOrRent(item)) {
          todaySpent += Number(item.amount) || 0;
        }
      }
    });

    // Reference daily target: Use netDailyAvg, or budget daily allowance
    const remainingBudget = Math.max(0, targetBudget - totalSpent);
    const daysLeft = Math.max(1, daysInPeriod - daysPassed);
    const dailyTargetLimit = (targetBudget > 0 && remainingBudget > 0)
      ? (remainingBudget / daysLeft)
      : (netDailyAvg > 0 ? netDailyAvg : 500);

    const todayRemaining = dailyTargetLimit - todaySpent;
    const todayPctUsed = dailyTargetLimit > 0 ? (todaySpent / dailyTargetLimit) * 100 : 0;

    if (todaySpentText) {
      todaySpentText.textContent = `Today: ₹${Math.round(todaySpent)}`;
    }

    if (todayRemainingText) {
      if (todayRemaining >= 0) {
        todayRemainingText.innerHTML = `Left: <span class="mono font-bold text-emerald-400">₹${Math.round(todayRemaining)}</span>`;
        todayRemainingText.className = 'font-semibold text-emerald-400';
      } else {
        todayRemainingText.innerHTML = `Exceeded: <span class="mono font-bold text-rose-500">₹${Math.round(Math.abs(todayRemaining))}</span>`;
        todayRemainingText.className = 'font-semibold text-rose-500';
      }
    }

    if (todaySpendProgressBar) {
      todaySpendProgressBar.style.width = Math.min(100, Math.max(0, todayPctUsed)) + '%';
      if (todayPctUsed > 100) {
        todaySpendProgressBar.className = 'bg-rose-500 h-full transition-all duration-500';
      } else if (todayPctUsed > 75) {
        todaySpendProgressBar.className = 'bg-amber-400 h-full transition-all duration-500';
      } else {
        todaySpendProgressBar.className = 'bg-emerald-500 h-full transition-all duration-500';
      }
    }

    if (kpiGrossAvgSubtext) {
      if (excludeFixedBills && fixedBillsAmount > 0) {
        kpiGrossAvgSubtext.innerHTML = `<span>Gross Avg: ${formatINR(grossDailyAvg)}/day <span class="text-emerald-400 font-semibold">(–₹${Math.round(fixedBillsAmount).toLocaleString('en-IN')} bills/rent)</span></span>`;
        kpiGrossAvgSubtext.classList.remove('hidden');
      } else {
        kpiGrossAvgSubtext.innerHTML = `<span>Gross Avg: ${formatINR(grossDailyAvg)}/day</span>`;
      }
    }

    if (toggleExcludeFixedBillsBtn) {
      if (excludeFixedBills) {
        toggleExcludeFixedBillsBtn.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold transition active:scale-95 cursor-pointer bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 self-start shrink-0 shadow-xs';
        if (excludeBillsSwitchTrack) excludeBillsSwitchTrack.className = 'w-6 h-3.5 rounded-full flex items-center p-0.5 transition-colors bg-emerald-500';
        if (excludeBillsSwitchKnob) excludeBillsSwitchKnob.className = 'w-2.5 h-2.5 rounded-full bg-white transition-transform translate-x-2.5 shadow-xs';
        if (excludeBillsBadgeText) {
          excludeBillsBadgeText.textContent = 'Excl. Bills';
          excludeBillsBadgeText.className = 'text-emerald-400 font-semibold whitespace-nowrap';
        }
      } else {
        toggleExcludeFixedBillsBtn.className = 'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[9px] font-bold transition active:scale-95 cursor-pointer bg-slate-500/10 text-slate-400 border border-slate-500/30 self-start shrink-0 shadow-xs';
        if (excludeBillsSwitchTrack) excludeBillsSwitchTrack.className = 'w-6 h-3.5 rounded-full flex items-center p-0.5 transition-colors bg-slate-600';
        if (excludeBillsSwitchKnob) excludeBillsSwitchKnob.className = 'w-2.5 h-2.5 rounded-full bg-slate-300 transition-transform translate-x-0 shadow-xs';
        if (excludeBillsBadgeText) {
          excludeBillsBadgeText.textContent = 'All Expenses';
          excludeBillsBadgeText.className = 'text-slate-400 font-semibold whitespace-nowrap';
        }
      }
    }

    // Top Categories (#1 and #2 Runner-Up)
    const catMap = {};
    filteredList.forEach(item => {
      catMap[item.category] = (catMap[item.category] || 0) + item.amount;
    });

    const sortedCats = Object.entries(catMap).sort((a, b) => b[1] - a[1]);
    const topCat = sortedCats[0] ? sortedCats[0][0] : 'None';
    const topCatAmt = sortedCats[0] ? sortedCats[0][1] : 0;
    const runnerUpCat = sortedCats[1] ? sortedCats[1][0] : null;
    const runnerUpAmt = sortedCats[1] ? sortedCats[1][1] : 0;

    const topCat1Bar = document.getElementById('topCat1Bar');
    const topCat2Bar = document.getElementById('topCat2Bar');
    const topCat1Dot = document.getElementById('topCat1Dot');
    const topCat2Dot = document.getElementById('topCat2Dot');
    const kpiRunnerUpCategory = document.getElementById('kpiRunnerUpCategory');
    const kpiRunnerUpAmount = document.getElementById('kpiRunnerUpAmount');
    const kpiTop2SharePct = document.getElementById('kpiTop2SharePct');

    // Vibrant distinct color palette for Top 1 and Top 2
    const color1 = '#10b981'; // Vibrant Emerald
    const color2 = '#06b6d4'; // Vibrant Cyan / Sky

    if (topCatAmt > 0) {
      const topCatPct = totalSpent > 0 ? (topCatAmt / totalSpent) * 100 : 0;
      kpiTopCategory.textContent = `${CATEGORY_ICONS[topCat] || '📦'} ${topCat}`;
      kpiTopCategoryAmount.textContent = `${formatINR(topCatAmt)} (${topCatPct.toFixed(1)}%)`;

      if (topCat1Dot) topCat1Dot.style.backgroundColor = color1;
      if (topCat1Bar) {
        topCat1Bar.style.width = `${Math.min(100, topCatPct)}%`;
        topCat1Bar.style.backgroundColor = color1;
      }

      if (runnerUpCat && runnerUpAmt > 0) {
        const runnerUpPct = totalSpent > 0 ? (runnerUpAmt / totalSpent) * 100 : 0;
        const combinedPct = topCatPct + runnerUpPct;

        if (topCat2Dot) topCat2Dot.style.backgroundColor = color2;
        if (kpiRunnerUpCategory) kpiRunnerUpCategory.textContent = `${runnerUpCat}`;
        if (kpiRunnerUpAmount) kpiRunnerUpAmount.textContent = `${formatINR(runnerUpAmt)} (${runnerUpPct.toFixed(0)}%)`;
        if (kpiTop2SharePct) kpiTop2SharePct.textContent = `${combinedPct.toFixed(0)}%`;

        if (topCat2Bar) {
          topCat2Bar.style.width = `${Math.min(100 - topCatPct, runnerUpPct)}%`;
          topCat2Bar.style.backgroundColor = color2;
        }
      } else {
        if (kpiRunnerUpCategory) kpiRunnerUpCategory.textContent = 'None';
        if (kpiRunnerUpAmount) kpiRunnerUpAmount.textContent = '₹0 (0%)';
        if (kpiTop2SharePct) kpiTop2SharePct.textContent = `${topCatPct.toFixed(0)}%`;
        if (topCat2Bar) topCat2Bar.style.width = '0%';
      }
    } else {
      kpiTopCategory.textContent = 'None';
      kpiTopCategoryAmount.textContent = '₹0.00 (0%)';
      if (kpiRunnerUpCategory) kpiRunnerUpCategory.textContent = 'None';
      if (kpiRunnerUpAmount) kpiRunnerUpAmount.textContent = '₹0 (0%)';
      if (kpiTop2SharePct) kpiTop2SharePct.textContent = '0% of total spend';
      if (topCat1Bar) topCat1Bar.style.width = '0%';
      if (topCat2Bar) topCat2Bar.style.width = '0%';
    }

    // Attach click handlers to KPI cards for instant transaction navigation
    const kpiTotalSpentCard = document.getElementById('kpiTotalSpentCard');
    if (kpiTotalSpentCard) {
      kpiTotalSpentCard.onclick = () => {
        openBreakdownModal({
          items: filteredList,
          totalSum: totalSpent,
          title: '💳 All Period Expenses',
          subtitle: `${filteredList.length} transactions totaling ${formatINR(totalSpent)}`,
          mascot: 'assets/mascots/ant-mascot.png',
          filterTerm: ''
        });
      };
    }

    const kpiTopCategoryCard = document.getElementById('kpiTopCategoryCard');
    if (kpiTopCategoryCard) {
      kpiTopCategoryCard.onclick = () => {
        if (!topCat || topCat === 'None' || topCatAmt <= 0) return;
        const topCatItems = filteredList.filter(e => e.category === topCat);
        openBreakdownModal({
          items: topCatItems,
          totalSum: topCatAmt,
          title: `${CATEGORY_ICONS[topCat] || '📦'} ${topCat} (#1 Category)`,
          subtitle: `${topCatItems.length} transactions accounting for ${((topCatAmt / (totalSpent || 1)) * 100).toFixed(1)}% of your expenses`,
          mascot: topCat === 'Food & Dining' ? 'assets/mascots/dino-mascot.png' : 'assets/mascots/ant-mascot.png',
          filterTerm: topCat
        });
      };
    }

    if (kpiRunnerUpRow) {
      kpiRunnerUpRow.onclick = () => {
        if (!runnerUpCat || runnerUpCat === 'None' || runnerUpAmt <= 0) return;
        const runnerCatItems = filteredList.filter(e => e.category === runnerUpCat);
        openBreakdownModal({
          items: runnerCatItems,
          totalSum: runnerUpAmt,
          title: `${CATEGORY_ICONS[runnerUpCat] || '📦'} ${runnerUpCat} (#2 Category)`,
          subtitle: `${runnerCatItems.length} transactions in runner-up category (${formatINR(runnerUpAmt)})`,
          mascot: runnerUpCat === 'Food & Dining' ? 'assets/mascots/dino-mascot.png' : 'assets/mascots/ant-mascot.png',
          filterTerm: runnerUpCat
        });
      };
    }

    categoryChartTotal.textContent = formatINR(totalSpent);

    // --- Metric 4: Month-over-Month (MoM) % Growth Pill ---
    const kpiMomBadge = document.getElementById('kpiMomBadge');
    const kpiMomComparisonText = document.getElementById('kpiMomComparisonText');

    if (kpiMomBadge) {
      let currentMonthSpent = totalSpent;
      let prevMonthSpent = 0;
      let prevMonthName = '';

      // Calculate MoM comparison based on date ranges
      const monthMap = {};
      expenses.forEach(e => {
        if (e.date && e.date.length >= 7) {
          const ym = e.date.substring(0, 7);
          monthMap[ym] = (monthMap[ym] || 0) + (Number(e.amount) || 0);
        }
      });
      const sortedYMs = Object.keys(monthMap).sort().reverse();
      if (sortedYMs.length >= 2) {
        const m1 = sortedYMs[0];
        const m2 = sortedYMs[1];
        currentMonthSpent = monthMap[m1];
        prevMonthSpent = monthMap[m2];
        const [y, m] = m2.split('-');
        prevMonthName = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', { month: 'short' });
      }

      if (prevMonthSpent > 0) {
        const diff = currentMonthSpent - prevMonthSpent;
        const pctChange = ((diff / prevMonthSpent) * 100).toFixed(1);
        kpiMomBadge.classList.remove('hidden');

        if (diff > 0) {
          kpiMomBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/10 text-rose-500 flex items-center gap-0.5';
          kpiMomBadge.innerHTML = `<span>+${pctChange}%</span> <span>↑</span>`;
          if (kpiMomComparisonText) kpiMomComparisonText.textContent = `+${formatINR(diff)} vs ${prevMonthName}`;
        } else {
          kpiMomBadge.className = 'text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 flex items-center gap-0.5';
          kpiMomBadge.innerHTML = `<span>${pctChange}%</span> <span>↓</span>`;
          if (kpiMomComparisonText) kpiMomComparisonText.textContent = `Saved ${formatINR(Math.abs(diff))} vs ${prevMonthName}`;
        }
      } else {
        kpiMomBadge.classList.add('hidden');
        if (kpiMomComparisonText) kpiMomComparisonText.textContent = `${count} total transactions`;
      }
    }

    // --- Metric 3: Spending Velocity / Burn Rate Alert ---
    const kpiVelocityBadge = document.getElementById('kpiVelocityBadge');
    const kpiBurnRateEstimate = document.getElementById('kpiBurnRateEstimate');

    if (kpiVelocityBadge) {
      if (targetBudget <= 0) {
        kpiVelocityBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-slate-400"></span><span>No Budget</span>`;
        kpiVelocityBadge.className = 'text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-400 whitespace-nowrap shrink-0 inline-flex items-center gap-1';
        if (kpiBurnRateEstimate) kpiBurnRateEstimate.innerHTML = `<span class="truncate">Burn Rate</span><span class="text-slate-400 font-medium">Set Limit</span>`;
      } else {
        const daysLeft = Math.max(1, daysInPeriod - daysPassed);
        const remainingBudget = targetBudget - totalSpent;
        const burnRatePerDay = Math.round(dailyAvg);

        if (remainingBudget <= 0) {
          kpiVelocityBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-rose-500 animate-pulse"></span><span>Budget Over 🔥</span>`;
          kpiVelocityBadge.className = 'text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-rose-500/15 text-rose-500 whitespace-nowrap shrink-0 inline-flex items-center gap-1';
          if (kpiBurnRateEstimate) {
            kpiBurnRateEstimate.innerHTML = `<span class="truncate">Burn Speed</span><span class="text-rose-400 font-semibold shrink-0">₹${burnRatePerDay}/day (Over)</span>`;
          }
        } else {
          const burnDaysRemaining = dailyAvg > 0 ? (remainingBudget / dailyAvg) : 999;

          if (burnDaysRemaining < daysLeft) {
            const outDays = Math.max(1, Math.round(burnDaysRemaining));
            kpiVelocityBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping"></span><span>Fast Burn ⚡</span>`;
            kpiVelocityBadge.className = 'text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-amber-500/15 text-amber-400 whitespace-nowrap shrink-0 inline-flex items-center gap-1';
            if (kpiBurnRateEstimate) {
              kpiBurnRateEstimate.innerHTML = `<span class="truncate">Runs Out In</span><span class="text-amber-400 font-semibold shrink-0">~${outDays} days</span>`;
            }
          } else {
            kpiVelocityBadge.innerHTML = `<span class="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse"></span><span>Safe Burn 🛡️</span>`;
            kpiVelocityBadge.className = 'text-[9px] sm:text-[10px] font-bold px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 whitespace-nowrap shrink-0 inline-flex items-center gap-1';
            if (kpiBurnRateEstimate) {
              kpiBurnRateEstimate.innerHTML = `<span class="truncate">Burn Speed</span><span class="text-emerald-400 font-semibold shrink-0">₹${burnRatePerDay}/day (Safe)</span>`;
            }
        }
      }
      }
    }
  }

  // --- Render Visual Charts ---
  function updateCharts(filteredList) {
    const isDark = document.documentElement.classList.contains('dark');
    const textColor = isDark ? '#94a3b8' : '#475569';
    const gridColor = isDark ? '#1e293b' : '#f1f5f9';

    // 1. Donut Chart: Category Breakdown
    const catMap = {};
    filteredList.forEach(item => {
      catMap[item.category] = (catMap[item.category] || 0) + item.amount;
    });

    const catLabels = Object.keys(catMap);
    const catData = Object.values(catMap);
    const catColors = catLabels.map(l => CATEGORY_COLORS[l] || '#10b981');

    const donutCtx = document.getElementById('categoryDonutChart').getContext('2d');
    const noCatEl = document.getElementById('noCategoryData');

    if (catData.length === 0) {
      noCatEl.classList.remove('hidden');
    } else {
      noCatEl.classList.add('hidden');
    }

    if (donutChart) donutChart.destroy();
    donutChart = new Chart(donutCtx, {
      type: 'doughnut',
      data: {
        labels: catLabels,
        datasets: [{
          data: catData,
          backgroundColor: catColors,
          borderColor: isDark ? '#0b0f17' : '#ffffff',
          borderWidth: 2,
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (evt, elements) => {
          if (elements && elements.length > 0) {
            const idx = elements[0].index;
            const cat = catLabels[idx];
            if (cat) {
              const catItems = filteredList.filter(e => e.category === cat);
              const catSum = catItems.reduce((s, e) => s + (e.amount || 0), 0);
              openBreakdownModal({
                items: catItems,
                totalSum: catSum,
                title: `${CATEGORY_ICONS[cat] || '📦'} ${cat} Breakdown`,
                subtitle: `${catItems.length} transactions recorded under ${cat}`,
                mascot: cat === 'Food & Dining' ? 'assets/mascots/dino-mascot.png' : 'assets/mascots/ant-mascot.png',
                filterTerm: cat
              });
            }
          }
        },
        plugins: {
          legend: {
            position: 'right',
            labels: {
              boxWidth: 10,
              color: textColor,
              font: { size: 10, family: 'Plus Jakarta Sans', weight: '600' }
            }
          },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${formatINR(ctx.raw)}`
            }
          }
        },
        cutout: '68%'
      }
    });

    // 2. Line Chart: Daily Spending Trend
    const dateMap = {};
    filteredList.forEach(item => {
      dateMap[item.date] = (dateMap[item.date] || 0) + item.amount;
    });

    const sortedDates = Object.keys(dateMap).sort();
    const trendValues = sortedDates.map(d => dateMap[d]);

    // Find peak day
    let peakDay = '-';
    let peakAmt = 0;
    sortedDates.forEach(d => {
      if (dateMap[d] > peakAmt) {
        peakAmt = dateMap[d];
        peakDay = `${formatDate(d)} (${formatINR(peakAmt)})`;
      }
    });
    peakDayLabel.textContent = `Peak: ${peakDay}`;

    const trendCtx = document.getElementById('dailyTrendChart').getContext('2d');
    const noTrendEl = document.getElementById('noTrendData');

    if (trendValues.length === 0) {
      noTrendEl.classList.remove('hidden');
    } else {
      noTrendEl.classList.add('hidden');
    }

    if (lineTrendChart) lineTrendChart.destroy();
    lineTrendChart = new Chart(trendCtx, {
      type: 'line',
      data: {
        labels: sortedDates.map(d => {
          const parts = d.split('-');
          return `${parts[2]}/${parts[1]}`;
        }),
        datasets: [{
          label: 'Daily Spend (₹)',
          data: trendValues,
          borderColor: '#10b981',
          backgroundColor: 'rgba(16, 185, 129, 0.1)',
          borderWidth: 2.5,
          tension: 0.35,
          fill: true,
          pointRadius: trendValues.length > 20 ? 1 : 3,
          pointHoverRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (evt, elements) => {
          if (elements && elements.length > 0) {
            const idx = elements[0].index;
            const d = sortedDates[idx];
            if (d) {
              const dayItems = filteredList.filter(e => e.date === d);
              const daySum = dayItems.reduce((s, e) => s + (e.amount || 0), 0);
              openBreakdownModal({
                items: dayItems,
                totalSum: daySum,
                title: `📅 ${formatDate(d)} Transactions`,
                subtitle: `${dayItems.length} expenses on this day (${formatINR(daySum)})`,
                mascot: 'assets/mascots/ant-mascot.png',
                filterTerm: d
              });
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor, font: { size: 10 } }
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { size: 10 },
              callback: (val) => formatCompactINR(val)
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` Spent: ${formatINR(ctx.raw)}`
            }
          }
        }
      }
    });

    // 3. Bar Chart: Payment Modes
    const paymentMap = { 'UPI': 0, 'Credit Card': 0, 'Debit Card': 0, 'Cash': 0, 'NetBanking': 0 };
    filteredList.forEach(item => {
      paymentMap[item.paymentMode] = (paymentMap[item.paymentMode] || 0) + item.amount;
    });

    const paymentCtx = document.getElementById('paymentModeChart').getContext('2d');
    const noPaymentEl = document.getElementById('noPaymentData');
    const payVals = Object.values(paymentMap);

    if (payVals.every(v => v === 0)) {
      noPaymentEl.classList.remove('hidden');
    } else {
      noPaymentEl.classList.add('hidden');
    }

    if (paymentBarChart) paymentBarChart.destroy();
    paymentBarChart = new Chart(paymentCtx, {
      type: 'bar',
      data: {
        labels: ['UPI', 'Credit Card', 'Debit Card', 'Cash', 'NetBanking'],
        datasets: [{
          data: [
            paymentMap['UPI'],
            paymentMap['Credit Card'],
            paymentMap['Debit Card'],
            paymentMap['Cash'],
            paymentMap['NetBanking']
          ],
          backgroundColor: ['#10b981', '#6366f1', '#3b82f6', '#f59e0b', '#8b5cf6'],
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (evt, elements) => {
          if (elements && elements.length > 0) {
            const idx = elements[0].index;
            const modes = ['UPI', 'Credit Card', 'Debit Card', 'Cash', 'NetBanking'];
            const mode = modes[idx];
            if (mode) {
              const modeItems = filteredList.filter(e => (e.paymentMode || 'UPI') === mode);
              const modeSum = modeItems.reduce((s, e) => s + (e.amount || 0), 0);
              openBreakdownModal({
                items: modeItems,
                totalSum: modeSum,
                title: `💳 ${mode} Payment Breakdown`,
                subtitle: `${modeItems.length} transactions paid via ${mode}`,
                mascot: mode === 'UPI' ? 'assets/mascots/ant-mascot.png' : 'assets/mascots/ghost-mascot.png',
                filterTerm: mode
              });
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor, font: { size: 10, weight: '500' } }
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { size: 10 },
              callback: (val) => formatCompactINR(val)
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` ${ctx.label}: ${formatINR(ctx.raw)}`
            }
          }
        }
      }
    });

    // 4. Bar Chart: Month-over-Month Comparison
    const allMonthMap = {};
    expenses.forEach(item => {
      if (item.date && item.date.length >= 7) {
        const ym = item.date.substring(0, 7);
        allMonthMap[ym] = (allMonthMap[ym] || 0) + item.amount;
      }
    });

    const sortedMonths = Object.keys(allMonthMap).sort();
    const monthlyCtx = document.getElementById('monthlyCompareChart').getContext('2d');
    const noMonthEl = document.getElementById('noMonthlyData');

    if (sortedMonths.length === 0) {
      noMonthEl.classList.remove('hidden');
    } else {
      noMonthEl.classList.add('hidden');
    }

    if (monthlyBarChart) monthlyBarChart.destroy();
    monthlyBarChart = new Chart(monthlyCtx, {
      type: 'bar',
      data: {
        labels: sortedMonths.map(ym => {
          const [y, m] = ym.split('-');
          return new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', { month: 'short', year: '2-digit' });
        }),
        datasets: [{
          label: 'Total Spent',
          data: sortedMonths.map(ym => allMonthMap[ym]),
          backgroundColor: '#3b82f6',
          borderRadius: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        onClick: (evt, elements) => {
          if (elements && elements.length > 0) {
            const idx = elements[0].index;
            const ym = sortedMonths[idx];
            if (ym) {
              const mItems = expenses.filter(e => e.date && e.date.startsWith(ym));
              const mSum = mItems.reduce((s, e) => s + (e.amount || 0), 0);
              const [y, m] = ym.split('-');
              const monthLabel = new Date(Number(y), Number(m) - 1, 1).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
              openBreakdownModal({
                items: mItems,
                totalSum: mSum,
                title: `🗓️ ${monthLabel} Expenses`,
                subtitle: `${mItems.length} transactions recorded in ${monthLabel}`,
                mascot: 'assets/mascots/ant-mascot.png',
                filterTerm: ym
              });
            }
          }
        },
        scales: {
          x: {
            grid: { display: false },
            ticks: { color: textColor, font: { size: 10 } }
          },
          y: {
            grid: { color: gridColor },
            ticks: {
              color: textColor,
              font: { size: 10 },
              callback: (val) => formatCompactINR(val)
            }
          }
        },
        plugins: {
          legend: { display: false },
          tooltip: {
            callbacks: {
              label: (ctx) => ` Total: ${formatINR(ctx.raw)}`
            }
          }
        }
      }
    });

    // --- Metric 2: Top 5 Merchants Leaderboard ---
    const topMerchantsList = document.getElementById('topMerchantsList');
    if (topMerchantsList) {
      const merchantMap = {};
      filteredList.forEach(item => {
        const m = (item.title || 'Other').trim();
        merchantMap[m] = (merchantMap[m] || 0) + item.amount;
      });

      const sortedMerchants = Object.entries(merchantMap)
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5);

      if (sortedMerchants.length === 0) {
        topMerchantsList.innerHTML = `<div class="py-4 text-center text-xs text-slate-400">No merchant transactions in this period</div>`;
      } else {
        const highestAmt = sortedMerchants[0][1] || 1;
        const totalFilterAmt = filteredList.reduce((s, e) => s + e.amount, 0) || 1;

        topMerchantsList.innerHTML = sortedMerchants.map(([mName, mAmt], idx) => {
          const rankColors = ['bg-amber-400 text-slate-950', 'bg-slate-300 text-slate-900', 'bg-amber-600 text-white', 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300', 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'];
          const pctOfTotal = ((mAmt / totalFilterAmt) * 100).toFixed(1);
          const barWidth = Math.min(100, Math.round((mAmt / highestAmt) * 100));
          const safeNameAttr = mName.replace(/"/g, '&quot;');

          return `
            <div data-merchant="${safeNameAttr}" class="top-merchant-row space-y-1 p-2 -mx-2 rounded-xl hover:bg-slate-100/80 dark:hover:bg-slate-800/80 cursor-pointer transition active:scale-[0.99] group" title="Click to view all transactions for ${safeNameAttr}">
              <div class="flex items-center justify-between text-xs">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-4 h-4 rounded-full ${rankColors[idx]} font-extrabold text-[10px] flex items-center justify-center shrink-0">
                    ${idx + 1}
                  </span>
                  <span class="font-semibold text-slate-900 dark:text-white truncate max-w-[180px] sm:max-w-xs group-hover:text-emerald-500 dark:group-hover:text-emerald-400 transition">${mName}</span>
                  <span class="text-[9px] text-emerald-500 dark:text-emerald-400 opacity-0 group-hover:opacity-100 transition shrink-0">&rarr;</span>
                </div>
                <div class="flex items-center gap-2 shrink-0">
                  <span class="text-[10px] text-slate-400">${pctOfTotal}%</span>
                  <span class="font-bold mono text-slate-900 dark:text-white">${formatINR(mAmt)}</span>
                </div>
              </div>
              <div class="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                <div class="bg-gradient-to-r from-emerald-500 to-teal-400 h-full rounded-full transition-all duration-500" style="width: ${barWidth}%;"></div>
              </div>
            </div>
          `;
        }).join('');

        // Attach click listeners to merchant rows
        topMerchantsList.querySelectorAll('.top-merchant-row').forEach(row => {
          row.onclick = () => {
            const m = row.getAttribute('data-merchant');
            if (m) {
              const mItems = filteredList.filter(e => (e.title || '').trim().toLowerCase() === m.toLowerCase() || (e.notes || '').toLowerCase().includes(m.toLowerCase()));
              const mSum = mItems.reduce((s, e) => s + (e.amount || 0), 0);
              openBreakdownModal({
                items: mItems,
                totalSum: mSum,
                title: `🏆 ${m} Breakdown`,
                subtitle: `${mItems.length} transactions for ${m} totaling ${formatINR(mSum)}`,
                mascot: 'assets/mascots/ant-mascot.png',
                filterTerm: m
              });
            }
          };
        });
      }
    }

    // --- Metric 1: Weekend vs Weekday Spend Ratio ---
    const weekdayAmountEl = document.getElementById('weekdayAmount');
    const weekendAmountEl = document.getElementById('weekendAmount');
    const weekdayBar = document.getElementById('weekdayBar');
    const weekendBar = document.getElementById('weekendBar');
    const weekdayPctEl = document.getElementById('weekdayPct');
    const weekendPctEl = document.getElementById('weekendPct');
    const weekendInsightText = document.getElementById('weekendInsightText');

    if (weekdayAmountEl && weekendAmountEl) {
      let weekdaySum = 0;
      let weekendSum = 0;
      const weekdayItems = [];
      const weekendItems = [];

      filteredList.forEach(item => {
        if (!item.date) return;
        const d = new Date(item.date);
        const dayOfWeek = d.getDay(); // 0 is Sunday, 6 is Saturday
        if (dayOfWeek === 0 || dayOfWeek === 6) {
          weekendSum += item.amount;
          weekendItems.push(item);
        } else {
          weekdaySum += item.amount;
          weekdayItems.push(item);
        }
      });

      const totalWeekSum = weekdaySum + weekendSum;
      const weekdayPct = totalWeekSum > 0 ? ((weekdaySum / totalWeekSum) * 100) : 50;
      const weekendPct = totalWeekSum > 0 ? ((weekendSum / totalWeekSum) * 100) : 50;

      weekdayAmountEl.textContent = formatINR(weekdaySum);
      weekendAmountEl.textContent = formatINR(weekendSum);

      if (weekdayBar) weekdayBar.style.width = `${weekdayPct.toFixed(1)}%`;
      if (weekendBar) weekendBar.style.width = `${weekendPct.toFixed(1)}%`;

      if (weekdayPctEl) weekdayPctEl.textContent = `${weekdayPct.toFixed(1)}% (${(weekdayPct > 0 ? '5 days/wk' : '')})`;
      if (weekendPctEl) weekendPctEl.textContent = `${weekendPct.toFixed(1)}% (${(weekendPct > 0 ? '2 days/wk' : '')})`;

      const weekdayBtn = document.getElementById('weekdayBtn');
      const weekendBtn = document.getElementById('weekendBtn');
      const barContainer = document.getElementById('weekendVsWeekdayBarContainer');

      if (weekdayBtn) {
        weekdayBtn.onclick = () => {
          openBreakdownModal({
            items: weekdayItems,
            totalSum: weekdaySum,
            title: '🗓️ Weekday Transactions (Mon–Fri)',
            subtitle: `${weekdayItems.length} transactions across workdays totaling ${formatINR(weekdaySum)}`,
            mascot: 'assets/mascots/ant-mascot.png',
            filterTerm: ''
          });
        };
      }
      if (weekendBtn) {
        weekendBtn.onclick = () => {
          openBreakdownModal({
            items: weekendItems,
            totalSum: weekendSum,
            title: '🏖️ Weekend Transactions (Sat–Sun)',
            subtitle: `${weekendItems.length} transactions on weekends totaling ${formatINR(weekendSum)}`,
            mascot: 'assets/mascots/dino-mascot.png',
            filterTerm: ''
          });
        };
      }
      if (barContainer) {
        barContainer.onclick = (e) => {
          const rect = barContainer.getBoundingClientRect();
          const clickX = e.clientX - rect.left;
          const ratio = clickX / rect.width;
          if (ratio <= (weekdayPct / 100)) {
            if (weekdayBtn) weekdayBtn.click();
          } else {
            if (weekendBtn) weekendBtn.click();
          }
        };
      }

      if (weekendInsightText) {
        if (totalWeekSum === 0) {
          weekendInsightText.textContent = 'No transaction data available yet.';
        } else if (weekendPct >= 40) {
          weekendInsightText.innerHTML = `⚠️ <strong class="text-pink-400 font-bold">${weekendPct.toFixed(0)}%</strong> of your expenses happen on just 2 weekend days! Consider setting weekend limits.`;
        } else {
          weekendInsightText.innerHTML = `✅ Healthy distribution! <strong class="text-indigo-400 font-bold">${weekdayPct.toFixed(0)}%</strong> of spending happens evenly across weekdays.`;
        }
      }
    }

    // --- Metric 3C: Small Purchase Leak Pie Chart (≤ ₹200) ---
    renderSmallLeakPieChart(filteredList);

    // --- Metric 3D: AI Financial Advisor & Savings Insights ---
    renderAISpendingInsights(filteredList);
  }

  // --- Dedicated Small Purchase Leak Pie Chart (≤ ₹200) ---
  function renderSmallLeakPieChart(filteredList) {
    const isDark = document.documentElement.classList.contains('dark');

    const badgeEl = document.getElementById('smallLeakTotalBadge');
    const canvasEl = document.getElementById('smallLeakPieChart');
    const noDataEl = document.getElementById('noSmallLeakData');
    const listEl = document.getElementById('smallLeakMerchantList');
    const noteEl = document.getElementById('smallLeakSummaryText');

    if (!canvasEl) return;

    // Filter transactions <= ₹200 and > 0
    const microItems = (filteredList || []).filter(e => (e.amount || 0) <= 200 && (e.amount || 0) > 0);
    const microTotal = microItems.reduce((sum, e) => sum + e.amount, 0);

    if (badgeEl) {
      badgeEl.textContent = `${formatINR(microTotal)} (${microItems.length} txns)`;
    }

    if (microItems.length === 0) {
      canvasEl.classList.add('hidden');
      if (noDataEl) noDataEl.classList.remove('hidden');
      if (listEl) {
        listEl.innerHTML = `
          <div class="py-6 text-center text-xs text-slate-400 bg-slate-900/40 rounded-xl border border-slate-800">
            No small leaks (≤ ₹200) found in selected period.
          </div>
        `;
      }
      if (noteEl) {
        noteEl.innerHTML = `Super! Intha period-la small purchases (≤ ₹200) ethuvum illa. Sneaky ants kitrunthu pocket safe! 🐜✨`;
      }
      if (smallLeakChart) {
        smallLeakChart.destroy();
        smallLeakChart = null;
      }
      return;
    }

    canvasEl.classList.remove('hidden');
    if (noDataEl) noDataEl.classList.add('hidden');

    // Aggregate by title / payee name
    const payeeMap = {};
    microItems.forEach(item => {
      let name = (item.title || 'Micro Expense').trim();
      name = name.replace(/^upi[-:\s]+/i, '').trim();
      if (!name) name = 'Micro Expense';
      if (!payeeMap[name]) {
        payeeMap[name] = { name, amount: 0, count: 0 };
      }
      payeeMap[name].amount += item.amount;
      payeeMap[name].count += 1;
    });

    const sortedPayees = Object.values(payeeMap).sort((a, b) => b.amount - a.amount);
    const topPayees = sortedPayees.slice(0, 5);
    const otherPayees = sortedPayees.slice(5);

    const labels = topPayees.map(p => p.name);
    const dataValues = topPayees.map(p => p.amount);

    if (otherPayees.length > 0) {
      const otherTotal = otherPayees.reduce((s, p) => s + p.amount, 0);
      labels.push(`Other Micro (${otherPayees.length})`);
      dataValues.push(otherTotal);
    }

    const sliceColors = [
      '#f59e0b', // Amber 500
      '#fbbf24', // Amber 400
      '#f97316', // Orange 500
      '#ef4444', // Red 500
      '#ec4899', // Pink 500
      '#8b5cf6', // Purple 500
      '#64748b'  // Slate 500
    ];

    // Handle clicking on a slice in the pie chart or merchant row
    function handleSmallLeakSliceClick(selectedLabel) {
      if (!selectedLabel) return;

      let targetItems = [];
      if (selectedLabel.startsWith('Other Micro')) {
        const topNames = new Set(topPayees.map(p => p.name.toLowerCase()));
        targetItems = microItems.filter(item => {
          let name = (item.title || 'Micro Expense').trim().replace(/^upi[-:\s]+/i, '').trim() || 'Micro Expense';
          return !topNames.has(name.toLowerCase());
        });
      } else {
        targetItems = microItems.filter(item => {
          let name = (item.title || 'Micro Expense').trim().replace(/^upi[-:\s]+/i, '').trim() || 'Micro Expense';
          return name.toLowerCase() === selectedLabel.toLowerCase();
        });
      }

      if (targetItems.length === 0) {
        targetItems = microItems.filter(item => (item.title || '').toLowerCase().includes(selectedLabel.toLowerCase()));
      }

      const totalSum = targetItems.reduce((s, e) => s + e.amount, 0);
      openMicroPurchasesModal(targetItems, totalSum, selectedLabel);
    }

    // Expose for inline onclick in merchant rows
    window.viewSmallLeakMerchant = handleSmallLeakSliceClick;

    if (smallLeakChart) smallLeakChart.destroy();

    const ctx = canvasEl.getContext('2d');
    smallLeakChart = new Chart(ctx, {
      type: 'doughnut',
      data: {
        labels: labels,
        datasets: [{
          data: dataValues,
          backgroundColor: sliceColors.slice(0, labels.length),
          borderWidth: 2,
          borderColor: isDark ? '#0f172a' : '#ffffff',
          hoverOffset: 6
        }]
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        cutout: '62%',
        onClick: (evt, activeElements) => {
          if (activeElements && activeElements.length > 0) {
            const elementIndex = activeElements[0].index;
            const clickedLabel = labels[elementIndex];
            handleSmallLeakSliceClick(clickedLabel);
          }
        },
        onHover: (event, chartElement) => {
          if (event.native && event.native.target) {
            event.native.target.style.cursor = chartElement[0] ? 'pointer' : 'default';
          }
        },
        plugins: {
          legend: {
            display: false
          },
          tooltip: {
            callbacks: {
              label: (ctx) => {
                const val = ctx.raw || 0;
                const pct = microTotal > 0 ? ((val / microTotal) * 100).toFixed(1) : 0;
                return ` ${ctx.label}: ${formatINR(val)} (${pct}%) — Click to view list`;
              }
            }
          }
        }
      }
    });

    // Populate Ranked Merchant Breakdown List
    if (listEl) {
      listEl.innerHTML = topPayees.map((payee, idx) => {
        const pct = microTotal > 0 ? ((payee.amount / microTotal) * 100).toFixed(0) : 0;
        const avg = payee.count > 0 ? Math.round(payee.amount / payee.count) : 0;
        const color = sliceColors[idx % sliceColors.length];
        const safeName = payee.name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
        const jsName = payee.name.replace(/\\/g, '\\\\').replace(/'/g, "\\'");

        return `
          <div onclick="window.viewSmallLeakMerchant('${jsName}')" class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-900/60 hover:bg-slate-100 dark:hover:bg-slate-800/80 border border-slate-200/80 dark:border-slate-800/80 transition cursor-pointer active:scale-[0.99] group text-xs">
            <div class="flex items-center gap-2 min-w-0 pr-2">
              <span class="w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold shrink-0 text-slate-950 shadow-xs" style="background-color: ${color}">
                ${idx + 1}
              </span>
              <div class="truncate">
                <div class="font-semibold text-slate-800 dark:text-slate-200 truncate group-hover:text-amber-500 transition-colors">${safeName}</div>
                <div class="text-[10px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                  <span>${payee.count} purchases</span>
                  <span>•</span>
                  <span>Avg: ₹${avg}</span>
                </div>
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="font-bold text-amber-600 dark:text-amber-400 mono">${formatINR(payee.amount)}</div>
              <div class="text-[10px] text-slate-400 font-medium">${pct}% leak</div>
            </div>
          </div>
        `;
      }).join('');

      if (otherPayees.length > 0) {
        const otherTotal = otherPayees.reduce((s, p) => s + p.amount, 0);
        const otherCount = otherPayees.reduce((s, p) => s + p.count, 0);
        const otherPct = microTotal > 0 ? ((otherTotal / microTotal) * 100).toFixed(0) : 0;
        listEl.innerHTML += `
          <div onclick="window.viewSmallLeakMerchant('Other Micro')" class="flex items-center justify-between p-2 rounded-xl bg-slate-50 dark:bg-slate-900/40 hover:bg-slate-100 dark:hover:bg-slate-800/60 border border-slate-200/60 dark:border-slate-800/50 transition cursor-pointer active:scale-[0.99] group text-xs">
            <div class="flex items-center gap-2 min-w-0 pr-2">
              <span class="w-5 h-5 rounded-full bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center text-[10px] font-bold shrink-0">
                +
              </span>
              <div class="truncate">
                <div class="font-semibold text-slate-700 dark:text-slate-300 truncate group-hover:text-amber-500 transition-colors">${otherPayees.length} other merchants</div>
                <div class="text-[10px] text-slate-400">${otherCount} micro-spends</div>
              </div>
            </div>
            <div class="text-right shrink-0">
              <div class="font-bold text-slate-600 dark:text-slate-300 mono">${formatINR(otherTotal)}</div>
              <div class="text-[10px] text-slate-400">${otherPct}% leak</div>
            </div>
          </div>
        `;
      }
    }

    // Populate Tanglish Insight Note
    if (noteEl) {
      const topPayee = topPayees[0];
      const topPct = microTotal > 0 ? ((topPayee.amount / microTotal) * 100).toFixed(0) : 0;
      const safeTopName = topPayee.name.replace(/</g, '&lt;').replace(/>/g, '&gt;');
      noteEl.innerHTML = `
        <strong>${microItems.length} micro-spends (≤ ₹200)</strong> serndhu motham <strong class="text-amber-600 dark:text-amber-300 mono">${formatINR(microTotal)}</strong> outgo aagirukku.
        Adhigama <span class="text-amber-600 dark:text-amber-300 font-semibold underline decoration-amber-500/50">${safeTopName}</span> ku mattum <strong class="text-amber-600 dark:text-amber-300 mono">${formatINR(topPayee.amount)}</strong> (${topPct}%) spend aagirukku. Slice-ah click panni exact transactions paarkalam!
      `;
    }
  }

  // Smart Engine to produce high-value actionable financial advice & leak detection
  function renderAISpendingInsights(filteredList) {
    const aiGrid = document.getElementById('aiInsightsGrid');
    if (!aiGrid) return;

    if (!filteredList || filteredList.length === 0) {
      aiGrid.innerHTML = `
        <div class="col-span-full py-4 text-center text-xs text-slate-400 bg-slate-900/40 rounded-xl border border-slate-800">
          Add or import transactions to activate AI financial analysis & savings recommendations.
        </div>
      `;
      updateMascotMoodBanner(null);
      return;
    }

    const totalSpent = filteredList.reduce((acc, c) => acc + (c.amount || 0), 0);
    const insights = [];

    // 1. Food & Dining / Delivery Leak Detection - 🦖 Foodie Dino Mascot
    const foodItems = filteredList.filter(e => e.category === 'Food & Dining' || /swiggy|zomato|kfc|mcdonald|domino|pizza|burger|eats|hotel|bhavan|bakery|canteen|food/i.test(e.title || ''));
    const foodSum = foodItems.reduce((s, e) => s + e.amount, 0);
    const foodPct = totalSpent > 0 ? (foodSum / totalSpent) * 100 : 0;

    if (foodItems.length > 0) {
      insights.push({
        type: 'food_dino',
        icon: 'utensils',
        mascot: 'assets/mascots/dino-mascot.png',
        animation: 'mascot-bob',
        color: 'emerald',
        badge: '🦖 Foodie Dino (Dining Monster)',
        title: `${foodItems.length} Food Outflows (${formatINR(foodSum)})`,
        desc: `${formatINR(foodSum)} spent on food & deliveries (${foodPct.toFixed(0)}%). Dino-ku food kuduthu budget karanjirukku!`,
        items: foodItems,
        totalSum: foodSum,
        modalTitle: '🦖 Foodie Dino (Food & Dining Orders)',
        modalSubtitle: `${foodItems.length} restaurant, delivery & food orders totaling ${formatINR(foodSum)}`,
        filterTerm: 'Food & Dining'
      });
    }

    // 2. Micro-Transactions / Small Leaks (transactions <= ₹200) - 🐜 Sugar Ant Mascot
    const microItems = filteredList.filter(e => e.amount <= 200 && e.amount > 0);
    const microSum = microItems.reduce((s, e) => s + e.amount, 0);
    if (microItems.length >= 3 && microSum > 100) {
      insights.push({
        type: 'micro',
        icon: 'coffee',
        mascot: 'assets/mascots/ant-mascot.png',
        animation: 'mascot-bob',
        color: 'amber',
        badge: '🐜 Sugar Ant Micro-Spends',
        title: `${microItems.length} Micro-Spends (Total: ${formatINR(microSum)})`,
        desc: `Chinna chinna tea, snacks, micro UPI spends (${microItems.length} times) serndhu ${formatINR(microSum)} karanjirukku! Idhu oru silent wallet drain.`,
        items: microItems,
        totalSum: microSum,
        modalTitle: '🐜 Sugar Ant Micro-Purchases (≤ ₹200)',
        modalSubtitle: `${microItems.length} small quick payments draining your wallet`,
        filterTerm: 'Micro'
      });
    }

    // 2B. Ghost Subscriptions / Recurring Phantom Leaks - 👻 Ghost Mascot
    const subRegex = /netflix|prime|amazon prime|hotstar|disney|spotify|youtube|apple|google\s*(?:storage|one|play)|gym|cult|membership|zee5|sonyliv|adobe|chatgpt|openai|icloud|subscription|autopay|mandate|amc|charges|maintenance|recharge|airtel|jio|vi|broadband|wifi|electricity|tneb|eb\s*bill|bill/i;
    const subItems = filteredList.filter(e => subRegex.test(e.title || '') || subRegex.test(e.notes || '') || e.category === 'Bills & Utilities');
    const subSum = subItems.reduce((s, e) => s + e.amount, 0);
    if (subItems.length > 0) {
      insights.push({
        type: 'ghost_sub',
        icon: 'credit-card',
        mascot: 'assets/mascots/ghost-mascot.png',
        animation: 'mascot-float',
        color: 'indigo',
        badge: '👻 Ghost Subscriptions (Phantom Leak)',
        title: `${subItems.length} Recurring/Bills (${formatINR(subSum)})`,
        desc: `${formatINR(subSum)} deducted across ${subItems.length} recurring mandates, bills & subscriptions. Unused services wallet-ah silent-aa drain pannum!`,
        items: subItems,
        totalSum: subSum,
        modalTitle: '👻 Ghost Subscriptions & Mandates',
        modalSubtitle: `${subItems.length} recurring subscriptions, autopays & bills (${formatINR(subSum)})`,
        filterTerm: 'Subscription'
      });
    } else {
      insights.push({
        type: 'ghost_sub',
        icon: 'shield-check',
        mascot: 'assets/mascots/ghost-mascot.png',
        animation: 'mascot-float',
        color: 'indigo',
        badge: '👻 Ghost Subscriptions Audit',
        title: `Zero Hidden Drains!`,
        desc: `No sneaky recurring OTT or subscription leaks detected in this period. Your automatic recurring outgo is safe.`,
        items: filteredList.slice(0, 15),
        totalSum: filteredList.slice(0, 15).reduce((s, e) => s + (e.amount || 0), 0),
        modalTitle: '👻 Recurring Spends Audit',
        modalSubtitle: 'No active recurring drains detected in this period',
        filterTerm: ''
      });
    }

    // 2C. Largest Single Outflow Alert - 🧛 Vampire Drain
    const sortedByAmount = [...filteredList].sort((a, b) => b.amount - a.amount);
    let topTxn = null;
    let topPct = 0;
    if (sortedByAmount.length > 0) {
      topTxn = sortedByAmount[0];
      topPct = totalSpent > 0 ? ((topTxn.amount / totalSpent) * 100).toFixed(0) : 0;
      const topOutflows = sortedByAmount.slice(0, 10);
      insights.push({
        type: 'heavy_outflow',
        icon: 'zap',
        mascot: 'assets/mascots/vampire-mascot.png',
        animation: 'mascot-float',
        color: 'rose',
        badge: '🧛 Vampire Drain (Largest Outflow)',
        title: `${topTxn.title}: ${formatINR(topTxn.amount)} (${topPct}%)`,
        desc: `A single expense accounted for ${topPct}% of your total statement outgo! Sudden big outflows liquid emergency runway-ah drain pannirum.`,
        items: topOutflows,
        totalSum: topOutflows.reduce((s, e) => s + (e.amount || 0), 0),
        modalTitle: '🧛 Vampire Drain (Top Outflows)',
        modalSubtitle: `Top ${topOutflows.length} single largest expense drains on your finances`,
        filterTerm: topTxn.title
      });
    }

    // 3. Top Merchant Dominance
    const merchantMap = {};
    filteredList.forEach(e => {
      const m = (e.title || 'Other').trim();
      merchantMap[m] = (merchantMap[m] || 0) + e.amount;
    });
    const sortedM = Object.entries(merchantMap).sort((a, b) => b[1] - a[1]);
    if (sortedM.length > 0) {
      const [topM, topMAmt] = sortedM[0];
      const mPct = totalSpent > 0 ? (topMAmt / totalSpent) * 100 : 0;
      if (mPct >= 30 && totalSpent > 2000) {
        const mItems = filteredList.filter(e => (e.title || '').trim().toLowerCase() === topM.toLowerCase() || (e.notes || '').toLowerCase().includes(topM.toLowerCase()));
        insights.push({
          type: 'dominance',
          icon: 'target',
          color: 'blue',
          badge: 'Top Payee Concentration',
          title: `${topM} took ${mPct.toFixed(0)}% of funds`,
          desc: `${formatINR(topMAmt)} went to a single payee. Monitor recurring transfers or consolidate vendor payments.`,
          items: mItems,
          totalSum: topMAmt,
          modalTitle: `🎯 ${topM} Spending Breakdown`,
          modalSubtitle: `${mItems.length} transactions sent to ${topM} (${mPct.toFixed(0)}% of statement)`,
          filterTerm: topM
        });
      }
    }

    // 4. Peak Spending Day of the Week (Option 2)
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const dayTotals = [0, 0, 0, 0, 0, 0, 0];
    const dayCounts = [0, 0, 0, 0, 0, 0, 0];

    filteredList.forEach(e => {
      if (!e.date) return;
      const dayIdx = new Date(e.date).getDay();
      if (!isNaN(dayIdx)) {
        dayTotals[dayIdx] += e.amount;
        dayCounts[dayIdx]++;
      }
    });

    let maxDayIdx = 0;
    let maxDayAmt = 0;
    for (let d = 0; d < 7; d++) {
      if (dayTotals[d] > maxDayAmt) {
        maxDayAmt = dayTotals[d];
        maxDayIdx = d;
      }
    }

    if (maxDayAmt > 0 && totalSpent > 0) {
      const peakDayPct = ((maxDayAmt / totalSpent) * 100).toFixed(0);
      const peakName = dayNames[maxDayIdx];
      const isWeekendDay = maxDayIdx === 0 || maxDayIdx === 6;
      const dayItems = filteredList.filter(e => e.date && new Date(e.date).getDay() === maxDayIdx);

      insights.push({
        type: 'peak_day',
        icon: 'calendar',
        color: isWeekendDay ? 'rose' : 'blue',
        badge: 'Peak Spend Day 📊',
        title: `${peakName} is your Highest Spend Day (${peakDayPct}%)`,
        desc: `${formatINR(maxDayAmt)} spent across ${dayCounts[maxDayIdx]} transactions on ${peakName}s. Setting a daily limit on this day can save significant funds.`,
        items: dayItems,
        totalSum: maxDayAmt,
        modalTitle: `📅 ${peakName} Spending Breakdown`,
        modalSubtitle: `${dayItems.length} transactions recorded on ${peakName}s (${formatINR(maxDayAmt)})`,
        filterTerm: peakName
      });
    }

    // 5. Positive Savings Achievement
    if (monthlyBudget > 0 && totalSpent < (monthlyBudget * 0.75)) {
      const savedProjected = monthlyBudget - totalSpent;
      insights.push({
        type: 'positive',
        icon: 'piggy-bank',
        color: 'emerald',
        badge: 'Savings Milestone',
        title: `Under Target Budget!`,
        desc: `You are maintaining a strong buffer with ${formatINR(savedProjected)} remaining under limit. Recommended: Allocate 50% to mutual funds or emergency fund.`,
        items: filteredList,
        totalSum: totalSpent,
        modalTitle: '🟢 Budget Compliant Transactions',
        modalSubtitle: `${filteredList.length} expenses within budget limit`,
        filterTerm: ''
      });
    }

    // Dynamic Productive Financial Metrics & Smart Savings Actions
    if (insights.length < 3) {
      // Metric A: Daily Run-Rate & Projected Month-End Spend
      const uniqueDates = new Set(filteredList.filter(e => e.date).map(e => e.date));
      const activeDaysCount = Math.max(1, uniqueDates.size);
      const dailyAverage = totalSpent / activeDaysCount;
      const daysInMonth = 30;
      const projectedMonthTotal = dailyAverage * daysInMonth;

      if (dailyAverage > 0) {
        insights.push({
          type: 'daily_pace',
          icon: 'trending-up',
          color: 'blue',
          badge: 'Daily Spending Velocity',
          title: `Daily Average: ${formatINR(dailyAverage)}/day`,
          desc: `Based on ${activeDaysCount} active days, your estimated 30-day projected spend is ${formatINR(projectedMonthTotal)}. Keep daily spend under ${formatINR(monthlyBudget > 0 ? monthlyBudget / 30 : dailyAverage * 0.8)} to maximize monthly wealth.`,
          items: filteredList,
          totalSum: totalSpent,
          modalTitle: '📈 Daily Pace Transactions',
          modalSubtitle: `${filteredList.length} expenses tracked across ${activeDaysCount} active days`,
          filterTerm: ''
        });
      }
    }

    if (insights.length < 3) {
      // Metric C: High-Volume Category Breakdown
      const catCounts = {};
      filteredList.forEach(e => {
        catCounts[e.category] = (catCounts[e.category] || 0) + 1;
      });
      const topFreqCat = Object.entries(catCounts).sort((a, b) => b[1] - a[1])[0];
      if (topFreqCat) {
        const catItems = filteredList.filter(e => e.category === topFreqCat[0]);
        const catSum = catItems.reduce((s, e) => s + (e.amount || 0), 0);
        insights.push({
          type: 'frequency',
          icon: 'activity',
          color: 'emerald',
          badge: 'Top Frequency Category',
          title: `${topFreqCat[0]}: ${topFreqCat[1]} Transactions`,
          desc: `Most of your transaction activity concentrates in ${topFreqCat[0]}. Reviewing recurring payments in this bucket provides the fastest path to monthly savings.`,
          items: catItems,
          totalSum: catSum,
          modalTitle: `📦 ${topFreqCat[0]} Transactions`,
          modalSubtitle: `${catItems.length} transactions in ${topFreqCat[0]} (${formatINR(catSum)})`,
          filterTerm: topFreqCat[0]
        });
      }
    }

    // Render cards with full-height transparent mascots & mobile optimization
    aiGrid.innerHTML = insights.slice(0, 4).map((item, idx) => {
      const colorMap = {
        rose: { bg: 'bg-rose-50/50 dark:bg-rose-500/10 border-rose-200/80 dark:border-rose-500/20 text-rose-600 dark:text-rose-400', badge: 'bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30', text: 'text-rose-600 dark:text-rose-400' },
        amber: { bg: 'bg-amber-50/50 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/20 text-amber-700 dark:text-amber-400', badge: 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300 border border-amber-200 dark:border-amber-500/30', text: 'text-amber-700 dark:text-amber-400' },
        blue: { bg: 'bg-blue-50/50 dark:bg-blue-500/10 border-blue-200/80 dark:border-blue-500/20 text-blue-600 dark:text-blue-400', badge: 'bg-blue-100 dark:bg-blue-500/20 text-blue-700 dark:text-blue-300 border border-blue-200 dark:border-blue-500/30', text: 'text-blue-600 dark:text-blue-400' },
        emerald: { bg: 'bg-emerald-50/50 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/20 text-emerald-700 dark:text-emerald-400', badge: 'bg-emerald-100 dark:bg-emerald-500/20 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-500/30', text: 'text-emerald-700 dark:text-emerald-400' },
        indigo: { bg: 'bg-indigo-50/50 dark:bg-indigo-500/10 border-indigo-200/80 dark:border-indigo-500/20 text-indigo-600 dark:text-indigo-400', badge: 'bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-500/30', text: 'text-indigo-600 dark:text-indigo-400' }
      };
      const theme = colorMap[item.color] || colorMap.indigo;
      const count = item.items ? item.items.length : 0;

      return `
        <div data-ai-idx="${idx}" class="relative overflow-hidden p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-slate-900/95 border ${theme.bg} shadow-sm dark:shadow-lg dark:shadow-black/20 flex flex-col justify-between hover:border-emerald-500/50 transition group cursor-pointer hover:scale-[1.01] active:scale-[0.99]" title="Click to view transactions">
          
          <div class="flex items-center justify-between gap-3">
            <!-- Left Text Content -->
            <div class="flex-1 min-w-0 space-y-1.5">
              <div class="flex items-center gap-2 flex-wrap">
                <span class="text-[9px] font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full ${theme.badge}">
                  ${item.badge}
                </span>
                <span class="text-[10px] ${theme.text} font-bold flex items-center gap-1 group-hover:underline">
                  <span>View ${count > 0 ? count + ' txns' : 'all'}</span>
                  <span>&rarr;</span>
                </span>
              </div>
              <h4 class="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tracking-tight group-hover:text-emerald-600 dark:group-hover:text-emerald-400 transition">
                ${item.title}
              </h4>
              <p class="text-[11px] sm:text-xs text-slate-600 dark:text-slate-300/90 leading-relaxed pr-1 line-clamp-3 sm:line-clamp-none">
                ${item.desc}
              </p>
            </div>

            <!-- Right Full-Height Mascot (Transparent, No White Box, Mobile-Scaled) -->
            ${item.mascot ? `
              <div class="shrink-0 flex items-center justify-center self-center z-10">
                <img src="${item.mascot}" alt="${item.badge}" class="h-24 sm:h-28 md:h-32 w-auto max-w-[85px] sm:max-w-[105px] object-contain drop-shadow-2xl select-none pointer-events-none transition-transform duration-200 group-hover:scale-105 ${item.animation || 'mascot-float'}" />
              </div>
            ` : `
              <div class="shrink-0">
                <div class="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800/80 flex items-center justify-center border border-slate-200 dark:border-slate-700/60">
                  <i data-lucide="${item.icon}" class="w-4 h-4 ${theme.bg.split(' ')[2]}"></i>
                </div>
              </div>
            `}
          </div>

          <div class="mt-2.5 pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-[10px] sm:text-[11px] ${theme.text} font-medium z-10">
            <span>Tap card to view ${count > 0 ? count : ''} matching transactions</span>
            <span>&rarr;</span>
          </div>
        </div>
      `;
    }).join('');

    // Attach click listeners to all AI cards
    aiGrid.querySelectorAll('[data-ai-idx]').forEach(cardEl => {
      const idx = parseInt(cardEl.dataset.aiIdx, 10);
      const item = insights[idx];
      if (item && item.items) {
        cardEl.addEventListener('click', () => {
          openBreakdownModal({
            items: item.items,
            totalSum: item.totalSum,
            title: item.modalTitle || item.title,
            subtitle: item.modalSubtitle || item.desc,
            mascot: item.mascot || 'assets/mascots/ant-mascot.png',
            filterTerm: item.filterTerm || ''
          });
        });
      }
    });

    // Update Mascot Live Mood Banner with latest insights & stats
    updateMascotMoodBanner({
      filteredList,
      totalSpent,
      microItems,
      microSum,
      foodItems,
      foodSum,
      foodPct,
      subItems,
      subSum,
      topTxn,
      topPct
    });

    if (window.lucide) lucide.createIcons();
  }

  // ==========================================
  // 🎭 MASCOT LIVE MOOD BAR & WRAPPED STORIES
  // ==========================================
  let currentMascotStoryData = null;
  let storyCurrentIndex = 0;
  let storyAutoAdvanceTimer = null;
  const STORY_DURATION_MS = 6000;

  function updateMascotMoodBanner(data) {
    currentMascotStoryData = data;
    const banner = document.getElementById('mascotMoodBanner');
    const mascotImg = document.getElementById('moodMascotImg');
    const pulseDot = document.getElementById('moodPulseDot');
    const pulsePing = document.getElementById('moodPulsePing');
    const statusBadge = document.getElementById('moodStatusBadge');
    const leakSummary = document.getElementById('moodLeakSummary');
    const adviceText = document.getElementById('moodAdviceText');

    if (!banner || !mascotImg) return;

    function updatePulseStatus(color, isPinging = true) {
      if (pulsePing) {
        pulsePing.className = isPinging 
          ? `animate-ping absolute inline-flex h-full w-full rounded-full bg-${color}-400 opacity-75`
          : 'hidden';
      }
      if (pulseDot) {
        pulseDot.className = `relative inline-flex rounded-full h-3.5 w-3.5 bg-${color}-500 border-2 border-white dark:border-slate-950 shadow-sm`;
      }
    }

    if (!data || !data.filteredList || data.filteredList.length === 0) {
      mascotImg.src = 'assets/mascots/ant-mascot.png';
      mascotImg.className = 'h-12 sm:h-14 w-auto object-contain drop-shadow-xl mascot-float select-none';
      updatePulseStatus('slate', false);
      if (statusBadge) {
        statusBadge.className = 'text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-500/15 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-500/20';
        statusBadge.textContent = '⚪ Ready to Track';
      }
      if (leakSummary) leakSummary.textContent = 'No spends recorded yet';
      if (adviceText) adviceText.textContent = 'Add or import transactions to awaken the financial mascots!';
      return;
    }

    const { totalSpent, microItems, microSum, foodItems, foodSum, foodPct, subItems, subSum, topTxn, topPct } = data;

    const isVampireAlert = (topTxn && Number(topPct) >= 35 && totalSpent > 2000) || (monthlyBudget > 0 && totalSpent > monthlyBudget);
    const isFoodAlert = foodPct >= 30 && foodSum >= 800;
    const isMicroAlert = microItems.length >= 4 && microSum >= 300;
    const isGhostAlert = subItems.length >= 2;

    if (isVampireAlert && topTxn) {
      mascotImg.src = 'assets/mascots/vampire-mascot.png';
      mascotImg.className = 'h-12 sm:h-14 w-auto object-contain drop-shadow-xl mascot-float select-none';
      updatePulseStatus('rose', true);
      if (statusBadge) {
        statusBadge.className = 'text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-rose-100 dark:bg-rose-500/20 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-500/30';
        statusBadge.textContent = '🔴 Vampire Drain Active';
      }
      if (leakSummary) leakSummary.textContent = `Biggest: ${topTxn.title} (${formatINR(topTxn.amount)})`;
      if (adviceText) adviceText.textContent = `Vampire single swipe took ${topPct}% of your budget! Emergency runway alert.`;
    } else if (isFoodAlert) {
      mascotImg.src = 'assets/mascots/dino-mascot.png';
      mascotImg.className = 'h-12 sm:h-14 w-auto object-contain drop-shadow-xl mascot-bob select-none';
      updatePulseStatus('emerald', true);
      if (statusBadge) {
        statusBadge.className = 'text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/30';
        statusBadge.textContent = '🦖 Foodie Dino Feasting!';
      }
      if (leakSummary) leakSummary.textContent = `${foodItems.length} Food orders (${formatINR(foodSum)})`;
      if (adviceText) adviceText.textContent = `Swiggy & food took ${foodPct.toFixed(0)}% of your expenses. Dino stomach full, wallet light!`;
    } else if (isMicroAlert) {
      mascotImg.src = 'assets/mascots/ant-mascot.png';
      mascotImg.className = 'h-12 sm:h-14 w-auto object-contain drop-shadow-xl mascot-bob select-none';
      updatePulseStatus('amber', true);
      if (statusBadge) {
        statusBadge.className = 'text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-400 border border-amber-200 dark:border-amber-500/30';
        statusBadge.textContent = '🐜 Sugar Ant Micro-Leak';
      }
      if (leakSummary) leakSummary.textContent = `${microItems.length} small spends ≤ ₹200 (${formatINR(microSum)})`;
      if (adviceText) adviceText.textContent = `Chinna chinna tea & snack spends total ${formatINR(microSum)}. Small drops make an ocean!`;
    } else if (isGhostAlert) {
      mascotImg.src = 'assets/mascots/ghost-mascot.png';
      mascotImg.className = 'h-12 sm:h-14 w-auto object-contain drop-shadow-xl mascot-float select-none';
      updatePulseStatus('indigo', true);
      if (statusBadge) {
        statusBadge.className = 'text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-500/20 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-500/30';
        statusBadge.textContent = '👻 Ghost Mandates Active';
      }
      if (leakSummary) leakSummary.textContent = `${subItems.length} recurring subs (${formatINR(subSum)})`;
      if (adviceText) adviceText.textContent = `Autopays & recurring services active. Audit unused apps to stop silent leaks.`;
    } else {
      mascotImg.src = 'assets/mascots/ant-mascot.png';
      mascotImg.className = 'h-12 sm:h-14 w-auto object-contain drop-shadow-xl mascot-float select-none';
      updatePulseStatus('emerald', false);
      if (statusBadge) {
        statusBadge.className = 'text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-500/15 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-500/20';
        statusBadge.textContent = '🟢 Budget Healthy';
      }
      if (leakSummary) leakSummary.textContent = `Mascots are chilling!`;
      if (adviceText) adviceText.textContent = `Spends are well under control (${formatINR(totalSpent)}). Keep building wealth!`;
    }

    // Wire interactive click on banner to show matching transactions based on active mascot/alert
    banner.onclick = () => {
      if (isVampireAlert && topTxn) {
        const largeItems = [...data.filteredList].sort((a, b) => b.amount - a.amount).slice(0, 10);
        openBreakdownModal({
          items: largeItems,
          totalSum: largeItems.reduce((s, e) => s + (e.amount || 0), 0),
          title: '🧛 Vampire Drain (Top Outflows)',
          subtitle: `Single swipe of ${formatINR(topTxn.amount)} took ${topPct}% of your budget! Click any transaction to view.`,
          mascot: 'assets/mascots/vampire-mascot.png',
          filterTerm: topTxn.title
        });
      } else if (isFoodAlert) {
        openBreakdownModal({
          items: foodItems,
          totalSum: foodSum,
          title: '🦖 Foodie Dino Feasting (Food Spends)',
          subtitle: `${foodItems.length} food orders totaling ${formatINR(foodSum)} (${foodPct.toFixed(0)}% of total outgo).`,
          mascot: 'assets/mascots/dino-mascot.png',
          filterTerm: 'Food & Dining'
        });
      } else if (isMicroAlert) {
        openBreakdownModal({
          items: microItems,
          totalSum: microSum,
          title: '🐜 Sugar Ant Micro-Purchases (≤ ₹200)',
          subtitle: `${microItems.length} small quick payments totaling ${formatINR(microSum)}.`,
          mascot: 'assets/mascots/ant-mascot.png',
          filterTerm: 'Micro'
        });
      } else if (isGhostAlert) {
        openBreakdownModal({
          items: subItems,
          totalSum: subSum,
          title: '👻 Ghost Subscriptions & Mandates',
          subtitle: `${subItems.length} recurring mandates and bills totaling ${formatINR(subSum)}.`,
          mascot: 'assets/mascots/ghost-mascot.png',
          filterTerm: 'Subscription'
        });
      } else {
        openBreakdownModal({
          items: data.filteredList.slice(0, 25),
          totalSum: totalSpent,
          title: '🟢 Budget Overview Transactions',
          subtitle: `Viewing recent expenses (${formatINR(totalSpent)} total). All systems healthy!`,
          mascot: 'assets/mascots/ant-mascot.png',
          filterTerm: ''
        });
      }
    };
  }

  function openMascotStoryModal() {
    const modal = document.getElementById('mascotWrappedModal');
    if (!modal) return;
    modal.classList.remove('hidden');
    storyCurrentIndex = 0;
    renderStorySlide(storyCurrentIndex);
  }

  function closeMascotStoryModal() {
    const modal = document.getElementById('mascotWrappedModal');
    if (modal) modal.classList.add('hidden');
    if (storyAutoAdvanceTimer) {
      clearTimeout(storyAutoAdvanceTimer);
      storyAutoAdvanceTimer = null;
    }
  }

  function renderStorySlide(idx) {
    if (storyAutoAdvanceTimer) {
      clearTimeout(storyAutoAdvanceTimer);
      storyAutoAdvanceTimer = null;
    }

    const totalSlides = 5;
    if (idx < 0) idx = 0;
    if (idx >= totalSlides) {
      closeMascotStoryModal();
      return;
    }
    storyCurrentIndex = idx;

    // Update progress bars
    for (let i = 0; i < totalSlides; i++) {
      const bar = document.getElementById(`storyBar${i}`);
      if (bar) {
        bar.style.transition = 'none';
        if (i < idx) {
          bar.style.width = '100%';
        } else if (i === idx) {
          bar.style.width = '0%';
          setTimeout(() => {
            bar.style.transition = `width ${STORY_DURATION_MS}ms linear`;
            bar.style.width = '100%';
          }, 30);
        } else {
          bar.style.width = '0%';
        }
      }
    }

    // Update slide number & buttons
    const slideNumberEl = document.getElementById('storySlideNumber');
    if (slideNumberEl) slideNumberEl.textContent = `${idx + 1} / ${totalSlides}`;

    const prevBtn = document.getElementById('prevStorySlideBtn');
    if (prevBtn) {
      prevBtn.disabled = idx === 0;
      prevBtn.style.opacity = idx === 0 ? '0.4' : '1';
      prevBtn.style.cursor = idx === 0 ? 'not-allowed' : 'pointer';
    }

    const nextBtn = document.getElementById('nextStorySlideBtn');
    if (nextBtn) {
      if (idx === totalSlides - 1) {
        nextBtn.innerHTML = `Done ✓`;
        nextBtn.className = 'px-5 py-2 rounded-xl text-xs font-bold bg-emerald-500 hover:bg-emerald-600 text-slate-950 shadow-md shadow-emerald-500/20 transition active:scale-95';
      } else {
        nextBtn.innerHTML = `Next &rarr;`;
        nextBtn.className = 'px-5 py-2 rounded-xl text-xs font-bold bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-md shadow-amber-500/20 transition active:scale-95';
      }
    }

    const tagEl = document.getElementById('storySlideTag');
    const bodyEl = document.getElementById('storySlideBody');
    if (!bodyEl) return;

    const data = currentMascotStoryData || {
      filteredList: (expenses || []),
      totalSpent: (expenses || []).reduce((a, b) => a + (b.amount || 0), 0),
      microItems: (expenses || []).filter(e => e.amount <= 200 && e.amount > 0),
      microSum: (expenses || []).filter(e => e.amount <= 200 && e.amount > 0).reduce((s, e) => s + e.amount, 0),
      foodItems: (expenses || []).filter(e => e.category === 'Food & Dining' || /swiggy|zomato|kfc|mcdonald|domino|pizza|burger|eats|hotel|bhavan|bakery|canteen|food/i.test(e.title || '')),
      foodSum: 0,
      foodPct: 0,
      subItems: [],
      subSum: 0,
      topTxn: null,
      topPct: 0
    };

    const { filteredList, totalSpent, microItems, microSum, foodItems, foodSum, foodPct, subItems, subSum, topTxn, topPct } = data;

    if (idx === 0) {
      if (tagEl) tagEl.textContent = 'CHAPTER 1: SPENDING OVERVIEW';
      const activeDays = Math.max(1, new Set(filteredList.filter(e => e.date).map(e => e.date)).size);
      const avgPerTxn = filteredList.length > 0 ? (totalSpent / filteredList.length) : 0;
      bodyEl.innerHTML = `
        <div class="relative py-2">
          <div class="absolute inset-0 bg-amber-500/10 rounded-full blur-2xl"></div>
          <img src="assets/mascots/ant-mascot.png" class="h-32 sm:h-36 w-auto object-contain drop-shadow-2xl mascot-float relative z-10 mx-auto select-none" />
        </div>
        <div class="space-y-2">
          <span class="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/20">
            Statement Atmosphere
          </span>
          <h3 class="text-2xl sm:text-3xl font-black text-white tracking-tight font-mono">
            ${formatINR(totalSpent)}
          </h3>
          <p class="text-xs sm:text-sm text-slate-300 max-w-xs mx-auto leading-relaxed">
            Across <strong class="text-white">${filteredList.length} transactions</strong> recorded in this period.
          </p>
        </div>
        <div class="w-full bg-slate-800/60 rounded-2xl p-3.5 border border-slate-700/60 text-left text-xs space-y-2 mt-2">
          <div class="flex justify-between items-center text-slate-300">
            <span class="flex items-center gap-1.5"><i data-lucide="calendar" class="w-3.5 h-3.5 text-amber-400"></i> Active Days:</span>
            <span class="text-white font-bold font-mono">${activeDays} days</span>
          </div>
          <div class="flex justify-between items-center text-slate-300">
            <span class="flex items-center gap-1.5"><i data-lucide="calculator" class="w-3.5 h-3.5 text-emerald-400"></i> Avg Spend / Txn:</span>
            <span class="text-white font-bold font-mono">${formatINR(avgPerTxn)}</span>
          </div>
          <div class="flex justify-between items-center text-slate-300">
            <span class="flex items-center gap-1.5"><i data-lucide="shield" class="w-3.5 h-3.5 text-indigo-400"></i> Monthly Budget:</span>
            <span class="text-white font-bold font-mono">${monthlyBudget > 0 ? formatINR(monthlyBudget) : 'Not set'}</span>
          </div>
        </div>
      `;
    } else if (idx === 1) {
      if (tagEl) tagEl.textContent = 'CHAPTER 2: SUGAR ANT LEAK';
      bodyEl.innerHTML = `
        <div class="relative py-2">
          <div class="absolute inset-0 bg-amber-500/15 rounded-full blur-2xl"></div>
          <img src="assets/mascots/ant-mascot.png" class="h-32 sm:h-36 w-auto object-contain drop-shadow-2xl mascot-bob relative z-10 mx-auto select-none" />
        </div>
        <div class="space-y-2">
          <span class="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-500/20">
            🐜 Micro-Purchases (≤ ₹200)
          </span>
          <h3 class="text-2xl sm:text-3xl font-black text-amber-400 tracking-tight font-mono">
            ${formatINR(microSum)}
          </h3>
          <p class="text-xs sm:text-sm text-slate-300 max-w-xs mx-auto leading-relaxed">
            You made <strong class="text-amber-300">${microItems.length} small quick swipes</strong>. Chinna chinna tea, coffee & snacks serndhu silent-aa wallet-ah drain panniduchu!
          </p>
        </div>
        <div class="w-full bg-amber-500/10 rounded-2xl p-3.5 border border-amber-500/20 text-left text-xs space-y-1.5 text-amber-200">
          <div class="font-bold flex items-center gap-1.5 text-amber-300">
            <span>💡 Ant's Wealth Rule:</span>
          </div>
          <p class="text-[11px] leading-relaxed text-amber-100/90">
            "A small leak will sink a great ship." Cutting just 2 micro expenses daily saves up to <strong class="text-white">${formatINR(2000)}/month</strong>!
          </p>
        </div>
      `;
    } else if (idx === 2) {
      if (tagEl) tagEl.textContent = 'CHAPTER 3: FOODIE DINO HUNT';
      bodyEl.innerHTML = `
        <div class="relative py-2">
          <div class="absolute inset-0 bg-emerald-500/15 rounded-full blur-2xl"></div>
          <img src="assets/mascots/dino-mascot.png" class="h-32 sm:h-36 w-auto object-contain drop-shadow-2xl mascot-bob relative z-10 mx-auto select-none" />
        </div>
        <div class="space-y-2">
          <span class="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-500/20">
            🦖 Dining & Food Monster
          </span>
          <h3 class="text-2xl sm:text-3xl font-black text-emerald-400 tracking-tight font-mono">
            ${formatINR(foodSum)} <span class="text-sm text-slate-300 font-sans font-semibold">(${foodPct.toFixed(0)}%)</span>
          </h3>
          <p class="text-xs sm:text-sm text-slate-300 max-w-xs mx-auto leading-relaxed">
            Food deliveries, Swiggy, Zomato & dining took <strong class="text-emerald-300">${foodItems.length} orders</strong>. Dino tummy is full!
          </p>
        </div>
        <div class="w-full bg-emerald-500/10 rounded-2xl p-3.5 border border-emerald-500/20 text-left text-xs space-y-1.5 text-emerald-200">
          <div class="font-bold flex items-center gap-1.5 text-emerald-300">
            <span>🍔 Dino's Money Hack:</span>
          </div>
          <p class="text-[11px] leading-relaxed text-emerald-100/90">
            Limit delivery app orders to weekends only. Preparing quick meals during weekdays protects your emergency savings runway!
          </p>
        </div>
      `;
    } else if (idx === 3) {
      if (tagEl) tagEl.textContent = 'CHAPTER 4: VAMPIRE & PHANTOM DRAINS';
      bodyEl.innerHTML = `
        <div class="flex items-center justify-center gap-4 py-2">
          <div class="relative">
            <img src="assets/mascots/vampire-mascot.png" class="h-28 sm:h-32 w-auto object-contain drop-shadow-2xl mascot-float select-none" />
          </div>
          <div class="relative">
            <img src="assets/mascots/ghost-mascot.png" class="h-28 sm:h-32 w-auto object-contain drop-shadow-2xl mascot-float select-none" />
          </div>
        </div>
        <div class="space-y-2">
          <span class="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-rose-500/15 text-rose-300 border border-rose-500/20">
            🧛 Vampire Spike & 👻 Ghost Subs
          </span>
          <h3 class="text-xl sm:text-2xl font-black text-rose-400 tracking-tight font-mono">
            ${topTxn ? `${formatINR(topTxn.amount)} (${topPct}%)` : 'No Big Spikes'}
          </h3>
          <p class="text-xs sm:text-sm text-slate-300 max-w-xs mx-auto leading-relaxed">
            ${topTxn ? `Top single outflow: <strong class="text-white">${topTxn.title}</strong> swallowed ${topPct}% of your funds!` : 'Spends were well dispersed across merchants.'}
            ${subItems.length > 0 ? `<br/><span class="text-indigo-300 mt-1 inline-block">👻 Ghost Mandates: ${subItems.length} recurring subs (${formatINR(subSum)}).</span>` : ''}
          </p>
        </div>
        <div class="w-full bg-rose-500/10 rounded-2xl p-3.5 border border-rose-500/20 text-left text-xs space-y-1.5 text-rose-200">
          <div class="font-bold flex items-center gap-1.5 text-rose-300">
            <span>🛡️ Vampire Defense Shield:</span>
          </div>
          <p class="text-[11px] leading-relaxed text-rose-100/90">
            Before any transaction over ₹3,000, enforce the 24-hour cooling-off rule. Cancel unused OTT/gym auto-debits regularly!
          </p>
        </div>
      `;
    } else if (idx === 4) {
      if (tagEl) tagEl.textContent = 'FINAL REPORT: MASCOT SCORECARD';
      let scoreGrade = 'A+';
      let scoreBadge = 'Budget Master 👑';
      let scoreVerdict = 'Brilliant discipline! All four financial mascots are happy and your runway is strong.';

      if (foodPct >= 40 || microItems.length >= 10 || (topTxn && Number(topPct) >= 50)) {
        scoreGrade = 'C+';
        scoreBadge = 'High Leak Alert ⚠️';
        scoreVerdict = 'Mascots had a wild feast! Review food deliveries and small swipe leaks to get back on track.';
      } else if (foodPct >= 28 || microItems.length >= 6 || (topTxn && Number(topPct) >= 35)) {
        scoreGrade = 'B+';
        scoreBadge = 'Steady Saver 🌿';
        scoreVerdict = 'Good spending discipline overall with a few micro leaks. You are in good control!';
      }

      bodyEl.innerHTML = `
        <div class="grid grid-cols-4 gap-2 w-full max-w-xs mx-auto py-1">
          <div class="p-2 bg-amber-500/10 rounded-2xl border border-amber-500/20 flex flex-col items-center">
            <img src="assets/mascots/ant-mascot.png" class="h-10 sm:h-12 w-auto object-contain select-none" />
            <span class="text-[9px] font-bold text-amber-300 mt-1">Ant</span>
            <span class="text-[11px] font-extrabold text-white">${microItems.length <= 5 ? 'A+' : 'B'}</span>
          </div>
          <div class="p-2 bg-emerald-500/10 rounded-2xl border border-emerald-500/20 flex flex-col items-center">
            <img src="assets/mascots/dino-mascot.png" class="h-10 sm:h-12 w-auto object-contain select-none" />
            <span class="text-[9px] font-bold text-emerald-300 mt-1">Dino</span>
            <span class="text-[11px] font-extrabold text-white">${foodPct <= 30 ? 'A' : 'C+'}</span>
          </div>
          <div class="p-2 bg-indigo-500/10 rounded-2xl border border-indigo-500/20 flex flex-col items-center">
            <img src="assets/mascots/ghost-mascot.png" class="h-10 sm:h-12 w-auto object-contain select-none" />
            <span class="text-[9px] font-bold text-indigo-300 mt-1">Ghost</span>
            <span class="text-[11px] font-extrabold text-white">${subItems.length <= 2 ? 'A+' : 'B'}</span>
          </div>
          <div class="p-2 bg-rose-500/10 rounded-2xl border border-rose-500/20 flex flex-col items-center">
            <img src="assets/mascots/vampire-mascot.png" class="h-10 sm:h-12 w-auto object-contain select-none" />
            <span class="text-[9px] font-bold text-rose-300 mt-1">Vampire</span>
            <span class="text-[11px] font-extrabold text-white">${Number(topPct) <= 30 ? 'A' : 'B-'}</span>
          </div>
        </div>

        <div class="space-y-1.5 my-1">
          <span class="text-[10px] font-bold uppercase tracking-widest px-3 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
            ${scoreBadge}
          </span>
          <h3 class="text-3xl sm:text-4xl font-black text-transparent bg-clip-text bg-gradient-to-r from-amber-400 via-emerald-400 to-rose-400">
            Grade ${scoreGrade}
          </h3>
          <p class="text-xs text-slate-300 max-w-xs mx-auto leading-relaxed">
            ${scoreVerdict}
          </p>
        </div>

        <button id="finishStoryBtn" type="button" class="w-full py-3 rounded-2xl text-xs font-bold bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-600 hover:to-teal-600 text-slate-950 shadow-xl shadow-emerald-500/20 active:scale-95 transition">
          🎉 Awesome! Back to Dashboard
        </button>
      `;

      const finishBtn = document.getElementById('finishStoryBtn');
      if (finishBtn) finishBtn.addEventListener('click', closeMascotStoryModal);
    }

    if (window.lucide) lucide.createIcons();

    // Auto-advance to next slide after duration
    storyAutoAdvanceTimer = setTimeout(() => {
      if (idx < totalSlides - 1) {
        renderStorySlide(idx + 1);
      } else {
        closeMascotStoryModal();
      }
    }, STORY_DURATION_MS);
  }

  // Mascot Story Listeners
  const openStoryBtn = document.getElementById('openMascotStoryBtn');
  if (openStoryBtn) openStoryBtn.addEventListener('click', openMascotStoryModal);

  const closeStoryBtn = document.getElementById('closeStoryModalBtn');
  if (closeStoryBtn) closeStoryBtn.addEventListener('click', closeMascotStoryModal);

  const prevStoryBtn = document.getElementById('prevStorySlideBtn');
  if (prevStoryBtn) {
    prevStoryBtn.addEventListener('click', () => {
      renderStorySlide(storyCurrentIndex - 1);
    });
  }

  const nextStoryBtn = document.getElementById('nextStorySlideBtn');
  if (nextStoryBtn) {
    nextStoryBtn.addEventListener('click', () => {
      if (storyCurrentIndex === 4) {
        closeMascotStoryModal();
      } else {
        renderStorySlide(storyCurrentIndex + 1);
      }
    });
  }

  const wrappedModal = document.getElementById('mascotWrappedModal');
  if (wrappedModal) {
    wrappedModal.addEventListener('click', (e) => {
      if (e.target === wrappedModal) closeMascotStoryModal();
    });
  }

  const storyBodyEl = document.getElementById('storySlideBody');
  if (storyBodyEl) {
    storyBodyEl.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      const rect = storyBodyEl.getBoundingClientRect();
      const clickX = e.clientX - rect.left;
      if (clickX < rect.width * 0.35) {
        renderStorySlide(storyCurrentIndex - 1);
      } else {
        if (storyCurrentIndex === 4) {
          closeMascotStoryModal();
        } else {
          renderStorySlide(storyCurrentIndex + 1);
        }
      }
    });
  }

  document.addEventListener('keydown', (e) => {
    const modal = document.getElementById('mascotWrappedModal');
    if (!modal || modal.classList.contains('hidden')) return;
    if (e.key === 'Escape') closeMascotStoryModal();
    if (e.key === 'ArrowRight') {
      if (storyCurrentIndex === 4) closeMascotStoryModal();
      else renderStorySlide(storyCurrentIndex + 1);
    }
    if (e.key === 'ArrowLeft') renderStorySlide(storyCurrentIndex - 1);
  });

  // --- Micro-Purchases Breakdown Modal Logic ---
  const microPurchasesModal = document.getElementById('microPurchasesModal');
  const closeMicroModalBtn = document.getElementById('closeMicroModalBtn');
  const doneMicroModalBtn = document.getElementById('doneMicroModalBtn');
  const microModalList = document.getElementById('microModalList');
  const microModalTitle = document.getElementById('microModalTitle');
  const microModalSubtitle = document.getElementById('microModalSubtitle');
  const microModalTotal = document.getElementById('microModalTotal');

  // Universal Breakdown Modal Logic (Supports Micro Spends, Subscriptions, Large Outflows, Top Merchants, Categories)
  function openBreakdownModal(options, legacyTotalSum, legacyTitlePrefix) {
    if (!microPurchasesModal) return;

    let items = [];
    let totalSum = 0;
    let title = 'Transaction Breakdown';
    let subtitle = 'Click any item to jump to details';
    let mascot = 'assets/mascots/ant-mascot.png';
    let filterTerm = '';

    if (Array.isArray(options)) {
      items = options;
      totalSum = legacyTotalSum !== undefined ? legacyTotalSum : items.reduce((s, e) => s + (e.amount || 0), 0);
      if (legacyTitlePrefix) {
        title = `${legacyTitlePrefix} (≤ ₹200)`;
        subtitle = `${items.length} micro expenses. Click any item to jump to details.`;
        filterTerm = legacyTitlePrefix;
      } else {
        title = `${items.length} Micro-Purchases Breakdown`;
        subtitle = `All quick expenses ≤ ₹200 from this period`;
      }
      mascot = 'assets/mascots/ant-mascot.png';
    } else if (options && typeof options === 'object') {
      items = options.items || [];
      totalSum = options.totalSum !== undefined ? options.totalSum : items.reduce((s, e) => s + (e.amount || 0), 0);
      title = options.title || `${items.length} Transactions`;
      subtitle = options.subtitle || `${items.length} expenses recorded in this group`;
      mascot = options.mascot || 'assets/mascots/ant-mascot.png';
      filterTerm = options.filterTerm || '';
    }

    const mascotImg = document.getElementById('breakdownModalMascotImg') || microPurchasesModal.querySelector('img');
    if (mascotImg) {
      mascotImg.src = mascot;
    }

    if (microModalTitle) microModalTitle.textContent = title;
    if (microModalSubtitle) microModalSubtitle.textContent = subtitle;
    if (microModalTotal) {
      microModalTotal.innerHTML = `Total: <strong class="text-emerald-500 dark:text-emerald-400 font-mono text-sm">${formatINR(totalSum)}</strong> (${items.length} txns)`;
    }

    if (!items || items.length === 0) {
      microModalList.innerHTML = `
        <div class="py-8 text-center text-xs text-slate-400 space-y-1">
          <p class="font-semibold text-slate-300">No matching transactions</p>
          <p class="text-[11px]">There are no expenses recorded in this category for this period.</p>
        </div>
      `;
    } else {
      microModalList.innerHTML = items.map(item => {
        const catColor = CATEGORY_COLORS[item.category] || '#10b981';
        const catIcon = CATEGORY_ICONS[item.category] || '📦';
        const fullNarration = (item.notes && item.notes.trim().length > item.title.length ? item.notes : `${item.title}${item.notes && item.notes.trim() ? ' — ' + item.notes : ''}`);

        return `
          <div onclick="window.navigateToExpense('${item.id}')" class="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700/80 hover:border-emerald-500/50 dark:hover:border-emerald-500/50 flex items-start justify-between gap-3 text-xs cursor-pointer transition active:scale-[0.98] group">
            <div class="flex items-start gap-2.5 min-w-0 flex-1">
              <span class="w-8 h-8 rounded-lg flex items-center justify-center shrink-0 text-sm mt-0.5" style="background-color: ${catColor}20;">
                ${catIcon}
              </span>
              <div class="min-w-0 flex-1">
                <h5 class="font-bold text-slate-900 dark:text-white break-words group-hover:text-emerald-500 dark:group-hover:text-emerald-400 transition flex items-center gap-1.5">
                  <span>${item.title}</span>
                  <span class="text-[9px] text-emerald-500 dark:text-emerald-400 font-semibold px-1.5 py-0.2 rounded bg-emerald-500/10 shrink-0">Tap to View &rarr;</span>
                </h5>
                <div class="text-[10px] text-slate-400 flex items-center gap-1.5 mt-0.5 flex-wrap">
                  <span>${formatDate(item.date)}</span>
                  <span>•</span>
                  <span class="text-slate-500 dark:text-slate-300 font-medium">${item.paymentMode || 'UPI'}</span>
                  <span>•</span>
                  <span class="text-emerald-500 dark:text-emerald-400 font-medium">${item.category}</span>
                </div>
                <div class="text-[11px] text-slate-600 dark:text-slate-300 font-mono break-words leading-relaxed mt-1.5 p-1.5 rounded bg-slate-100 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 select-text">
                  ${fullNarration}
                </div>
              </div>
            </div>
            <div class="text-right shrink-0">
              <span class="mono font-bold text-slate-900 dark:text-white text-sm">${formatINR(item.amount)}</span>
            </div>
          </div>
        `;
      }).join('');
    }

    // Wire up filterInTableMicroBtn
    const filterBtn = document.getElementById('filterInTableMicroBtn');
    if (filterBtn) {
      filterBtn.onclick = function () {
        closeMicroModal();
        const searchInput = document.getElementById('searchExpenseInput');
        if (searchInput) {
          const term = (filterTerm && !filterTerm.startsWith('Other Micro')) ? filterTerm : '';
          searchInput.value = term;
          searchQuery = term;
          refreshView();
          const tableSection = document.getElementById('expenseListContainer') || document.getElementById('expenseTableBody');
          if (tableSection) {
            tableSection.scrollIntoView({ behavior: 'smooth' });
          }
        }
      };
    }

    microPurchasesModal.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
  }

  function openMicroPurchasesModal(items, totalSum, titlePrefix) {
    openBreakdownModal(items, totalSum, titlePrefix);
  }

  window.openBreakdownModal = openBreakdownModal;

  // Navigate to an expense item from breakdown modal
  window.navigateToExpense = function (id) {
    closeMicroModal();
    let rowEl = document.getElementById(`row_${id}`) || document.getElementById(`card_${id}`);
    if (!rowEl) {
      // If item is not currently visible due to active search filter, clear search to expose it
      const searchInput = document.getElementById('searchExpenseInput');
      if (searchInput && searchInput.value) {
        searchInput.value = '';
        searchQuery = '';
        refreshView();
        rowEl = document.getElementById(`row_${id}`) || document.getElementById(`card_${id}`);
      }
    }
    if (rowEl) {
      rowEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      rowEl.classList.add('ring-2', 'ring-emerald-400', 'bg-emerald-500/10');
      setTimeout(() => {
        rowEl.classList.remove('ring-2', 'ring-emerald-400', 'bg-emerald-500/10');
      }, 3000);
    }
    // Also trigger full details view modal
    if (window.viewTxnDetails) {
      window.viewTxnDetails(id);
    }
  };

  function closeMicroModal() {
    if (microPurchasesModal) microPurchasesModal.classList.add('hidden');
  }

  if (closeMicroModalBtn) closeMicroModalBtn.addEventListener('click', closeMicroModal);
  if (doneMicroModalBtn) doneMicroModalBtn.addEventListener('click', closeMicroModal);

  // --- Render Expense Table & Mobile Cards ---
  function renderExpenseList(filteredList) {
    tableItemCount.textContent = filteredList.length;

    if (filteredList.length === 0) {
      expenseTableBody.innerHTML = '';
      mobileExpenseCardList.innerHTML = '';
      emptyState.classList.remove('hidden');
      return;
    }

    emptyState.classList.add('hidden');

    // Desktop Table Rows
    expenseTableBody.innerHTML = filteredList.map(item => {
      const catColor = CATEGORY_COLORS[item.category] || '#10b981';
      const catIcon = CATEGORY_ICONS[item.category] || '📦';
      const fullTooltip = (item.notes && item.notes.length > item.title.length ? item.notes : `${item.title}${item.notes ? ' — ' + item.notes : ''}`).replace(/"/g, '&quot;');
      return `
        <tr id="row_${item.id}" class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition">
          <td class="py-3 px-4 text-slate-500 dark:text-slate-400 whitespace-nowrap">
            ${formatDate(item.date)}
          </td>
          <td class="py-3 px-4 text-slate-900 dark:text-white font-semibold group cursor-pointer" onclick="window.viewTxnDetails('${item.id}')" title="${fullTooltip}">
            <div class="hover:text-emerald-400 transition inline-flex items-center gap-1.5 flex-wrap">
              <span>${item.title}</span>
              <span class="text-[9px] text-slate-400 group-hover:text-emerald-400 font-normal">🔍</span>
            </div>
            ${item.notes ? `<div class="text-[11px] text-slate-400 font-normal break-words leading-relaxed group-hover:text-slate-300 transition mt-0.5 select-text">${item.notes}</div>` : ''}
          </td>
          <td class="py-3 px-4">
            <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-semibold" style="background-color: ${catColor}15; color: ${catColor}; border: 1px solid ${catColor}30;">
              <span>${catIcon}</span>
              <span>${item.category}</span>
            </span>
          </td>
          <td class="py-3 px-4">
            <span class="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[11px] bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
              ${item.paymentMode}
            </span>
          </td>
          <td class="py-3 px-4 text-right mono font-bold text-slate-900 dark:text-white text-sm">
            ${formatINR(item.amount)}
          </td>
          <td class="py-3 px-4 text-right whitespace-nowrap">
            <button onclick="window.editExpense('${item.id}')" class="p-1.5 text-slate-400 hover:text-blue-500 rounded transition" title="Edit">
              <i data-lucide="edit-3" class="w-4 h-4"></i>
            </button>
            <button onclick="window.deleteExpense('${item.id}')" class="p-1.5 text-slate-400 hover:text-rose-500 rounded transition" title="Delete">
              <i data-lucide="trash-2" class="w-4 h-4"></i>
            </button>
          </td>
        </tr>
      `;
    }).join('');

    // Mobile Card List
    mobileExpenseCardList.innerHTML = filteredList.map(item => {
      const catColor = CATEGORY_COLORS[item.category] || '#10b981';
      const catIcon = CATEGORY_ICONS[item.category] || '📦';
      const fullTooltip = (item.notes && item.notes.length > item.title.length ? item.notes : `${item.title}${item.notes ? ' — ' + item.notes : ''}`).replace(/"/g, '&quot;');
      return `
        <div id="card_${item.id}" class="bg-white dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5 flex items-start justify-between gap-3 shadow-sm group" title="${fullTooltip}">
          <div class="flex items-start gap-3 min-w-0 cursor-pointer flex-1" onclick="window.viewTxnDetails('${item.id}')">
            <div class="w-10 h-10 rounded-xl flex items-center justify-center text-lg shrink-0 mt-0.5" style="background-color: ${catColor}15;">
              ${catIcon}
            </div>
            <div class="min-w-0 flex-1">
              <h4 class="text-xs font-bold text-slate-900 dark:text-white break-words group-hover:text-emerald-400 transition flex items-center gap-1">
                <span>${item.title}</span>
                <span class="text-[8px] text-slate-400">🔍</span>
              </h4>
              <div class="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5">
                <span>${formatDate(item.date)}</span>
                <span>•</span>
                <span class="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300">${item.paymentMode}</span>
              </div>
              ${item.notes ? `<p class="text-[10px] text-slate-400 break-words leading-relaxed mt-1 select-text">${item.notes}</p>` : ''}
            </div>
          </div>
          <div class="text-right shrink-0">
            <div class="text-sm font-extrabold mono text-slate-900 dark:text-white">
              ${formatINR(item.amount)}
            </div>
            <div class="flex items-center justify-end gap-1 mt-1">
              <button onclick="window.editExpense('${item.id}')" class="p-1 text-slate-400 hover:text-blue-500 rounded">
                <i data-lucide="edit-3" class="w-3.5 h-3.5"></i>
              </button>
              <button onclick="window.deleteExpense('${item.id}')" class="p-1 text-slate-400 hover:text-rose-500 rounded">
                <i data-lucide="trash-2" class="w-3.5 h-3.5"></i>
              </button>
            </div>
          </div>
        </div>
      `;
    }).join('');

    if (window.lucide) lucide.createIcons();
  }

  // --- Master View Refresh ---
  function refreshView() {
    renderDatePresetsMenu();
    renderCategoryFilterPills();
    populateCategoryDropdowns();
    const filtered = getFilteredExpenses();
    updateKPIs(filtered);
    updateCharts(filtered);
    renderExpenseList(filtered);
  }

  // --- Add / Edit Expense Logic ---
  function openAddModal() {
    modalTitle.innerHTML = `<i data-lucide="plus-circle" class="w-5 h-5 text-emerald-500"></i> Add New Expense`;
    expenseIdInput.value = '';
    expenseForm.reset();
    formDate.value = new Date().toISOString().split('T')[0];
    expenseModal.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
    formAmount.focus();
  }

  // --- Transaction Details Modal Logic ---
  const txnDetailsModal = document.getElementById('txnDetailsModal');
  const closeTxnModalBtn = document.getElementById('closeTxnModalBtn');
  const doneTxnModalBtn = document.getElementById('doneTxnModalBtn');
  const copyTxnNarrationBtn = document.getElementById('copyTxnNarrationBtn');
  const txnModalMerchant = document.getElementById('txnModalMerchant');
  const txnModalDate = document.getElementById('txnModalDate');
  const txnModalAmount = document.getElementById('txnModalAmount');
  const txnModalCategory = document.getElementById('txnModalCategory');
  const txnModalMode = document.getElementById('txnModalMode');
  const txnModalFullMessage = document.getElementById('txnModalFullMessage');

  window.viewTxnDetails = function (id) {
    const item = expenses.find(e => e.id === id);
    if (!item || !txnDetailsModal) return;

    txnModalMerchant.textContent = item.title;
    txnModalDate.textContent = formatDate(item.date);
    txnModalAmount.textContent = formatINR(item.amount);
    txnModalCategory.textContent = `${CATEGORY_ICONS[item.category] || '📦'} ${item.category}`;
    txnModalCategory.style.backgroundColor = `${CATEGORY_COLORS[item.category] || '#10b981'}25`;
    txnModalCategory.style.color = CATEGORY_COLORS[item.category] || '#10b981';
    txnModalMode.textContent = `Paid via ${item.paymentMode}`;

    const rawMsg = item.notes && item.notes.trim() ? item.notes : item.title;
    txnModalFullMessage.textContent = rawMsg;

    txnDetailsModal.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
  };

  function closeTxnModal() {
    if (txnDetailsModal) txnDetailsModal.classList.add('hidden');
  }

  if (closeTxnModalBtn) closeTxnModalBtn.addEventListener('click', closeTxnModal);
  if (doneTxnModalBtn) doneTxnModalBtn.addEventListener('click', closeTxnModal);

  if (copyTxnNarrationBtn) {
    copyTxnNarrationBtn.addEventListener('click', () => {
      const text = txnModalFullMessage.textContent;
      if (text) {
        navigator.clipboard.writeText(text).then(() => {
          alert('Full bank narration copied to clipboard!');
        });
      }
    });
  }

  window.editExpense = function (id) {
    const item = expenses.find(e => e.id === id);
    if (!item) return;

    modalTitle.innerHTML = `<i data-lucide="edit-3" class="w-5 h-5 text-blue-500"></i> Edit Expense`;
    expenseIdInput.value = item.id;
    formAmount.value = item.amount;
    formTitle.value = item.title;
    formCategory.value = item.category;
    formPaymentMode.value = item.paymentMode;
    formDate.value = item.date;
    formNotes.value = item.notes || '';

    expenseModal.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
    formAmount.focus();
  };

  window.deleteExpense = function (id) {
    if (!confirm('Are you sure you want to delete this expense?')) return;
    expenses = expenses.filter(e => e.id !== id);
    saveData();
    refreshView();
  };

  function closeModal() {
    expenseModal.classList.add('hidden');
  }

  // --- Category UI Renderers ---
  function populateCategoryDropdowns() {
    if (!formCategory) return;
    const currentVal = formCategory.value;
    formCategory.innerHTML = Object.keys(CATEGORY_REGISTRY).map(cat => {
      const icon = CATEGORY_ICONS[cat];
      return `<option value="${cat}">${icon} ${cat}</option>`;
    }).join('');
    if (currentVal && CATEGORY_REGISTRY[currentVal]) {
      formCategory.value = currentVal;
    }
  }

  function renderCategoryFilterPills() {
    if (!categoryFilterPills) return;
    const catKeys = Object.keys(CATEGORY_REGISTRY);

    let pillsHtml = `
      <button data-cat="all" class="px-2.5 py-1 rounded-lg font-semibold ${selectedCategory === 'all' ? 'bg-emerald-500 text-slate-950' : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'} transition shrink-0 active:scale-95">All</button>
    `;

    catKeys.forEach(cat => {
      const isSel = selectedCategory === cat;
      const icon = CATEGORY_ICONS[cat];
      pillsHtml += `
        <button data-cat="${cat}" class="px-2.5 py-1 rounded-lg ${isSel ? 'font-semibold bg-emerald-500 text-slate-950' : 'font-medium bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'} transition shrink-0">
          ${icon} ${cat}
        </button>
      `;
    });

    // Add + Category Button
    pillsHtml += `
      <button id="openAddCategoryBtn" type="button" class="px-2.5 py-1 rounded-lg font-bold bg-emerald-500/10 hover:bg-emerald-500/20 text-emerald-400 border border-emerald-500/30 transition shrink-0 flex items-center gap-1 active:scale-95">
        <span>+ Add Category</span>
      </button>
    `;

    categoryFilterPills.innerHTML = pillsHtml;
  }

  // Pending Batch Update State
  let pendingBatchUpdate = null;

  // Form Submit
  expenseForm.addEventListener('submit', (e) => {
    e.preventDefault();
    const id = expenseIdInput.value;
    const amount = parseFloat(formAmount.value);
    const title = formTitle.value.trim();
    const category = formCategory.value;
    const paymentMode = formPaymentMode.value;
    const date = formDate.value;
    const notes = formNotes.value.trim();

    if (isNaN(amount) || amount <= 0 || !title || !date) {
      alert('Please fill all required fields with valid details.');
      return;
    }

    if (id) {
      // Edit
      const index = expenses.findIndex(e => e.id === id);
      if (index !== -1) {
        const oldExpense = expenses[index];
        const categoryChanged = oldExpense.category !== category;

        // Check if there are other transactions with same merchant/title with different category
        const matchingOtherExpenses = categoryChanged 
          ? expenses.filter(e => e.id !== id && e.title.toLowerCase().trim() === title.toLowerCase().trim() && e.category !== category)
          : [];

        expenses[index] = { id, title, amount, category, paymentMode, date, notes };
        saveData();
        closeModal();
        refreshView();

        // If category changed and similar transactions exist, ask permission!
        if (matchingOtherExpenses.length > 0) {
          showBatchCategoryPrompt(title, category, matchingOtherExpenses);
          return;
        }
      }
    } else {
      // Create
      const newExpense = {
        id: 'exp_' + Date.now(),
        title,
        amount,
        category,
        paymentMode,
        date,
        notes
      };
      expenses.unshift(newExpense);
      saveData();
      closeModal();
      refreshView();
    }
  });

  // Batch Category Update Modal Logic
  const batchCategoryModal = document.getElementById('batchCategoryModal');
  const batchMerchantName = document.getElementById('batchMerchantName');
  const batchNewCategory = document.getElementById('batchNewCategory');
  const batchMatchCount = document.getElementById('batchMatchCount');
  const batchSkipBtn = document.getElementById('batchSkipBtn');
  const batchConfirmBtn = document.getElementById('batchConfirmBtn');

  function showBatchCategoryPrompt(merchantTitle, newCat, matches) {
    if (!batchCategoryModal) return;
    pendingBatchUpdate = { merchantTitle, newCat, matchIds: matches.map(m => m.id) };
    if (batchMerchantName) batchMerchantName.textContent = merchantTitle;
    if (batchNewCategory) batchNewCategory.textContent = `${CATEGORY_ICONS[newCat] || ''} ${newCat}`;
    if (batchMatchCount) batchMatchCount.textContent = matches.length;
    batchCategoryModal.classList.remove('hidden');
    if (window.lucide) lucide.createIcons();
  }

  function closeBatchCategoryModal() {
    if (batchCategoryModal) batchCategoryModal.classList.add('hidden');
    pendingBatchUpdate = null;
  }

  if (batchSkipBtn) batchSkipBtn.addEventListener('click', closeBatchCategoryModal);
  if (batchConfirmBtn) {
    batchConfirmBtn.addEventListener('click', () => {
      if (pendingBatchUpdate && pendingBatchUpdate.matchIds) {
        let updatedCount = 0;
        expenses.forEach(e => {
          if (pendingBatchUpdate.matchIds.includes(e.id)) {
            e.category = pendingBatchUpdate.newCat;
            updatedCount++;
          }
        });
        saveData();
        refreshView();
        alert(`Success! Updated ${updatedCount} matching transactions for "${pendingBatchUpdate.merchantTitle}" to "${pendingBatchUpdate.newCat}".`);
      }
      closeBatchCategoryModal();
    });
  }

  // Custom Category Modal Logic
  const customCategoryModal = document.getElementById('customCategoryModal');
  const customCategoryForm = document.getElementById('customCategoryForm');
  const newCategoryNameInput = document.getElementById('newCategoryNameInput');
  const newCategoryIconInput = document.getElementById('newCategoryIconInput');
  const newCategoryColorInput = document.getElementById('newCategoryColorInput');
  const closeCategoryModalBtn = document.getElementById('closeCategoryModalBtn');
  const cancelCategoryModalBtn = document.getElementById('cancelCategoryModalBtn');

  function openCategoryModal() {
    if (customCategoryModal) {
      customCategoryForm.reset();
      newCategoryIconInput.value = '🏷️';
      newCategoryColorInput.value = '#10b981';
      customCategoryModal.classList.remove('hidden');
      newCategoryNameInput.focus();
    }
  }

  function closeCategoryModal() {
    if (customCategoryModal) customCategoryModal.classList.add('hidden');
  }

  if (closeCategoryModalBtn) closeCategoryModalBtn.addEventListener('click', closeCategoryModal);
  if (cancelCategoryModalBtn) cancelCategoryModalBtn.addEventListener('click', closeCategoryModal);

  if (customCategoryForm) {
    customCategoryForm.addEventListener('submit', (e) => {
      e.preventDefault();
      const name = (newCategoryNameInput.value || '').trim();
      const icon = (newCategoryIconInput.value || '').trim() || '🏷️';
      const color = newCategoryColorInput.value || '#10b981';

      if (!name) return;
      if (CATEGORY_REGISTRY[name]) {
        alert('A category with this name already exists!');
        return;
      }

      CATEGORY_REGISTRY[name] = { color, icon };
      saveCategories();
      populateCategoryDropdowns();
      renderCategoryFilterPills();
      refreshView();
      closeCategoryModal();
      alert(`Category "${icon} ${name}" created successfully!`);
    });
  }

  // Quick Amount Buttons
  document.querySelectorAll('.quick-amt-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const addVal = parseFloat(btn.dataset.amt) || 0;
      const current = parseFloat(formAmount.value) || 0;
      formAmount.value = (current + addVal).toFixed(2);
    });
  });

  // --- Budget Modal Logic ---
  function openBudgetModal() {
    if (budgetModal) {
      budgetInput.value = monthlyBudget;
      if (salaryCycleStartDayInput) {
        salaryCycleStartDayInput.value = salaryCycleStartDay.toString();
      }
      budgetModal.classList.remove('hidden');
      if (moreMenuDropdown) moreMenuDropdown.classList.add('hidden');
      budgetInput.focus();
    }
  }

  setBudgetOption.addEventListener('click', openBudgetModal);

  function closeBudgetModal() {
    if (budgetModal) budgetModal.classList.add('hidden');
  }

  closeBudgetModalBtn.addEventListener('click', closeBudgetModal);
  cancelBudgetBtn.addEventListener('click', closeBudgetModal);

  saveBudgetBtn.addEventListener('click', () => {
    const val = parseFloat(budgetInput.value);
    if (!isNaN(val) && val >= 0) {
      monthlyBudget = val;
      if (salaryCycleStartDayInput) {
        salaryCycleStartDay = parseInt(salaryCycleStartDayInput.value, 10) || 26;
      }
      saveBudget();
      closeBudgetModal();
      refreshView();
    } else {
      alert('Please enter a valid monthly budget amount.');
    }
  });

  // Toggle Exclude Fixed Rent & Bills listener
  if (toggleExcludeFixedBillsBtn) {
    toggleExcludeFixedBillsBtn.addEventListener('click', () => {
      excludeFixedBills = !excludeFixedBills;
      saveBudget();
      refreshView();
    });
  }

  // Helper to open native date picker smoothly on mobile & desktop
  function triggerDatePicker(inputEl) {
    if (!inputEl) return;
    try {
      if (typeof inputEl.showPicker === 'function') {
        inputEl.showPicker();
      } else {
        inputEl.focus();
        inputEl.click();
      }
    } catch (e) {
      inputEl.focus();
    }
  }

  const fromDateBox = document.getElementById('fromDateBox');
  const toDateBox = document.getElementById('toDateBox');

  if (fromDateBox && filterFromDate) {
    fromDateBox.addEventListener('click', (e) => {
      if (e.target !== filterFromDate) {
        triggerDatePicker(filterFromDate);
      }
    });
  }

  if (toDateBox && filterToDate) {
    toDateBox.addEventListener('click', (e) => {
      if (e.target !== filterToDate) {
        triggerDatePicker(filterToDate);
      }
    });
  }

  if (filterFromDate) {
    filterFromDate.addEventListener('click', () => {
      triggerDatePicker(filterFromDate);
    });
    filterFromDate.addEventListener('change', () => {
      selectedDateFrom = filterFromDate.value;
      refreshView();
    });
  }

  if (filterToDate) {
    filterToDate.addEventListener('click', () => {
      triggerDatePicker(filterToDate);
    });
    filterToDate.addEventListener('change', () => {
      selectedDateTo = filterToDate.value;
      refreshView();
    });
  }

  if (clearDateRangeBtn) {
    clearDateRangeBtn.addEventListener('click', () => {
      selectedDateFrom = '';
      selectedDateTo = '';
      if (filterFromDate) filterFromDate.value = '';
      if (filterToDate) filterToDate.value = '';
      if (datePresetsMenu) datePresetsMenu.classList.add('hidden');
      refreshView();
    });
  }

  if (datePresetQuickBtn && datePresetsMenu) {
    datePresetQuickBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      datePresetsMenu.classList.toggle('hidden');
      if (window.lucide) lucide.createIcons();
    });

    document.addEventListener('click', (e) => {
      const container = document.getElementById('dateRangeContainer');
      if (container && !container.contains(e.target)) {
        datePresetsMenu.classList.add('hidden');
      }
    });
  }

  // --- Export CSV ---
  exportCsvOption.addEventListener('click', () => {
    moreMenuDropdown.classList.add('hidden');
    if (expenses.length === 0) {
      alert('No expense data to export.');
      return;
    }

    const headers = ['ID', 'Date', 'Merchant_Title', 'Category', 'Payment_Mode', 'Amount_INR', 'Notes'];
    const rows = expenses.map(e => [
      e.id,
      e.date,
      `"${(e.title || '').replace(/"/g, '""')}"`,
      `"${e.category}"`,
      `"${e.paymentMode}"`,
      e.amount,
      `"${(e.notes || '').replace(/"/g, '""')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `Spendings_Backup_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  // --- Backup JSON ---
  backupJsonOption.addEventListener('click', () => {
    moreMenuDropdown.classList.add('hidden');
    const dataObj = {
      version: 1,
      exportedAt: new Date().toISOString(),
      monthlyBudget,
      expenses
    };
    const jsonStr = 'data:text/json;charset=utf-8,' + encodeURIComponent(JSON.stringify(dataObj, null, 2));
    const link = document.createElement('a');
    link.setAttribute('href', jsonStr);
    link.setAttribute('download', `Spendings_Tracker_Backup_${new Date().toISOString().split('T')[0]}.json`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  });

  // --- Restore JSON ---
  restoreJsonInput.addEventListener('change', (e) => {
    moreMenuDropdown.classList.add('hidden');
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (event) => {
      try {
        const parsed = JSON.parse(event.target.result);
        if (parsed && Array.isArray(parsed.expenses)) {
          expenses = parsed.expenses;
          if (parsed.monthlyBudget) monthlyBudget = parsed.monthlyBudget;
          saveData();
          saveBudget();
          refreshView();
          alert('Backup restored successfully!');
        } else {
          alert('Invalid backup file format.');
        }
      } catch (err) {
        alert('Failed to parse JSON file.');
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  });

  // --- Theme Toggle (Standalone Swinglytics Style) ---
  function applyTheme(isDark) {
    if (isDark) {
      document.documentElement.classList.add('dark');
      localStorage.setItem(STORAGE_KEY_THEME, 'dark');
      document.getElementById('themeColorMeta').setAttribute('content', '#0b0f17');
      if (themeIconSun) themeIconSun.classList.remove('hidden');
      if (themeIconMoon) themeIconMoon.classList.add('hidden');
    } else {
      document.documentElement.classList.remove('dark');
      localStorage.setItem(STORAGE_KEY_THEME, 'light');
      document.getElementById('themeColorMeta').setAttribute('content', '#ffffff');
      if (themeIconSun) themeIconSun.classList.add('hidden');
      if (themeIconMoon) themeIconMoon.classList.remove('hidden');
    }
    refreshView();
  }

  if (themeToggleBtn) {
    themeToggleBtn.addEventListener('click', () => {
      const isDark = document.documentElement.classList.contains('dark');
      applyTheme(!isDark);
    });
  }

  // Initialize Theme
  const savedTheme = localStorage.getItem(STORAGE_KEY_THEME);
  if (savedTheme === 'light') {
    applyTheme(false);
  } else {
    applyTheme(true);
  }

  // --- Category Filter Pills & Add Category Click ---
  categoryFilterPills.addEventListener('click', (e) => {
    const addBtn = e.target.closest('#openAddCategoryBtn');
    if (addBtn) {
      openCategoryModal();
      return;
    }

    const btn = e.target.closest('button');
    if (!btn || !btn.dataset.cat) return;
    const cat = btn.dataset.cat;
    selectedCategory = cat;

    refreshView();
  });

  // --- Search Input ---
  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value;
    refreshView();
  });

  // --- Dropdown Toggles & Click Outside ---
  if (moreMenuBtn) {
    moreMenuBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      if (moreMenuDropdown) moreMenuDropdown.classList.toggle('hidden');
    });
  }

  document.addEventListener('click', (e) => {
    const moreContainer = document.getElementById('moreMenuContainer');
    if (moreContainer && !moreContainer.contains(e.target)) {
      if (moreMenuDropdown) moreMenuDropdown.classList.add('hidden');
    }
  });

  // --- Modal Event Listeners ---
  openAddModalBtn.addEventListener('click', openAddModal);
  closeModalBtn.addEventListener('click', closeModal);
  cancelModalBtn.addEventListener('click', closeModal);

  // --- Bank Statement Parsing & Auto-Categorization Logic ---
  
  // Smart rule-based merchant & category identifier for Indian Transactions
  function categorizeTransaction(narration) {
    const text = (narration || '').toLowerCase();
    
    // Bank Charges, GST, EMI & AMC
    if (/amc|charges|annual maintenance|minimum balance|sms alert|service charge|chg|penal|gst|cgst|sgst|procng fee|processing fee|prin nb|int nbr|interest charge/i.test(text)) {
      return 'Bills & Utilities';
    }
    // Groceries & Supermarkets
    if (/blinkit|zepto|instamart|bigbasket|supermarket|super market|dmart|reliance fresh|spencer|provision|vegetable|fruit|dairy|milk|kirana|nilgiris|hygreva|hygrevar|store|market|grocer|mart|chicken|kala fruits/i.test(text)) {
      return 'Groceries';
    }
    // Food & Dining
    if (/swiggy|zomato|mcdonald|kfc|domino|starbucks|pizza|burger|cafe|tea|coffee|restaurant|hotel|baker|dhaba|eats|biryani|subway|iyankar|bakery|mess|canteen|food|sweets|juice|tiffin|bhavan|annapoorna|muniyandi|karaikudi|hungerbox|catering|plates/i.test(text)) {
      return 'Food & Dining';
    }
    // Travel & Fuel
    if (/irctc|railway|train|ticket|petrol|fuel|hpcl|bpcl|iocl|shell|uber|ola|rapido|makemytrip|indigo|air india|fastag|toll|parking|metro|flight|bp mahindra/i.test(text)) {
      return 'Travel & Fuel';
    }
    // Bills & Utilities
    if (/bescom|tneb|electricity|airtel|jio|vodafone|vi|broadband|wifi|water|gas|indane|bharat gas|billdesk|recharge|dth|tata play|lic|insurance|rent|interest|bhartiairtel/i.test(text)) {
      return 'Bills & Utilities';
    }
    // Shopping
    if (/rmkv|fabrics|textile|silks|clothing|apparel|amazon|flipkart|myntra|ajio|zara|h&m|decathlon|croma|reliance digital|reliance retail|meesho|nykaa|shoppers stop|lifestyle|westside|cloth|fashion|trendz|saloon|mobiles/i.test(text)) {
      return 'Shopping';
    }
    // Entertainment
    if (/netflix|spotify|hotstar|prime|youtube|cinema|pvr|inox|bookmyshow|game|playstation|disney|theatre/i.test(text)) {
      return 'Entertainment';
    }
    // Health
    if (/apollo|pharmacy|medplus|netmeds|1mg|hospital|clinic|doctor|lab|diagnostic|practo|dentist|healthcare|medlife/i.test(text)) {
      return 'Health';
    }
    return 'Others';
  }

  function detectPaymentMode(narration) {
    const text = (narration || '').toUpperCase();
    if (text.includes('UPI') || text.includes('VPA') || text.includes('GPAY') || text.includes('PAYTM') || text.includes('PHONEPE')) {
      return 'UPI';
    }
    if (text.includes('POS') || text.includes('CARD') || text.includes('ECOM')) {
      return 'Debit Card';
    }
    if (text.includes('ATM') || text.includes('CASH') || text.includes('WDL')) {
      return 'Cash';
    }
    if (text.includes('NEFT') || text.includes('RTGS') || text.includes('IMPS') || text.includes('INB') || text.includes('NETBANKING')) {
      return 'NetBanking';
    }
    return 'UPI';
  }

  // Expand common bank character-limit truncated words and clean terminal IDs
  function normalizeMerchantName(text) {
    if (!text) return text;
    let clean = text.trim();

    // Strip leading store / terminal codes e.g. "18457 APOLLO" -> "APOLLO"
    clean = clean.replace(/^\d{4,8}\s+/g, '');

    // Expand truncated words common in bank statements (due to 20-30 char limit)
    const expansions = [
      [/\bPHARMAC\b/i, 'PHARMACY'],
      [/\bSUPER\s+MARKE\b/i, 'SUPER MARKET'],
      [/\bENTERPRIS\b/i, 'ENTERPRISES'],
      [/\bTICKETIN\b/i, 'TICKETING'],
      [/\bCOMMUNICAT\b/i, 'COMMUNICATIONS'],
      [/\bTECHNOLOGI\b/i, 'TECHNOLOGIES'],
      [/\bPETROLEU\b/i, 'PETROLEUM'],
      [/\bHEALTHCAR\b/i, 'HEALTHCARE'],
      [/\bRESTAURAN\b/i, 'RESTAURANT'],
      [/\bIYANKAR\b/i, 'IYENGAR'],
      [/\bFABRICS\s+PRIVATE\b/i, 'FABRICS PVT LTD'],
      [/\bPROVISIO\b/i, 'PROVISIONS']
    ];
    for (const [regex, replacement] of expansions) {
      clean = clean.replace(regex, replacement);
    }
    return clean.trim();
  }

  // Clean raw bank narration into a readable merchant title
  function cleanMerchantTitle(narration) {
    if (!narration) return 'Expense';
    let s = narration.trim();

    // Strip trailing dashes/placeholders like ' - -' or ' --' or ' -'
    s = s.replace(/\s*-\s*-+\s*$/g, '').trim();

    // Remove Google Pay / UPI "Paid to " prefix e.g. "Paid to Reeta UPI: State Bank of In" -> "Reeta"
    if (/^paid\s+to\s+/i.test(s)) {
      s = s.replace(/^paid\s+to\s+/i, '').trim();
      // Remove trailing UPI ID or Bank suffixes like " | UPI: 123..." or " UPI: State Bank..."
      s = s.replace(/\s*\|\s*UPI:.*$/i, '')
           .replace(/\s*\|\s*Paid\s+by.*$/i, '')
           .replace(/\s+UPI:\s*.*$/i, '')
           .replace(/\s+Paid\s+by\s*.*$/i, '')
           .trim();
      if (s.length >= 2) {
        return normalizeMerchantName(s.length > 50 ? s.substring(0, 50) : s);
      }
    }

    // Specific HDFC EMI and Fee titles:
    if (/OFFUS\s+EMI,?\s*PROCNG\s+FEE/i.test(s)) return 'HDFC EMI Processing Fee';
    if (/OFFUS\s+EMI,?\s*PRIN/i.test(s)) return 'HDFC EMI Principal Payment';
    if (/OFFUS\s+EMI,?\s*INT/i.test(s)) return 'HDFC EMI Interest Charge';
    if (/CGST.*RATE/i.test(s)) return 'GST on Banking Charges (CGST)';
    if (/SGST.*RATE/i.test(s)) return 'GST on Banking Charges (SGST)';
    if (/BHARTIAIRTELLTD/i.test(s)) return 'Airtel Bill / Recharge';
    if (/WWW\s+AMAZON/i.test(s)) return 'Amazon Shopping';
    if (/RELIANCE\s+RETAIL/i.test(s)) return 'Reliance Retail';

    // SBI UPI Slash Format (Very Common in SBI Statements):
    // E.g. "UPI/DR/627335144120/Reeta/YES - -"
    // E.g. "UPI/DR/663979246860/KALA - -"
    // E.g. "UPI/DR/662409905256/HYGREVA/..."
    const sbiSlashUpiMatch = s.match(/UPI\/(?:DR|CR)\/\d+\/([^\/]+)(?:\/([^\/]+))?/i);
    if (sbiSlashUpiMatch && sbiSlashUpiMatch[1]) {
      let candidate = sbiSlashUpiMatch[1].replace(/\s*-\s*-+\s*$/g, '').trim();
      let extra = sbiSlashUpiMatch[2] ? sbiSlashUpiMatch[2].replace(/\s*-\s*-+\s*$/g, '').trim() : '';

      // Ignore known bank codes or generic status
      const bankCodes = /^(YES|YESB|HDFC|ICICI|SBI|SBIN|AXIS|UTIB|BARB|KKBK|PUNB|CNRB|PAYTM|AIRP|DR|CR)$/i;
      if (extra && !bankCodes.test(extra) && isNaN(extra)) {
        candidate = candidate + ' (' + extra + ')';
      }

      if (candidate.length >= 2 && !/^\d+$/.test(candidate)) {
        return normalizeMerchantName(candidate.length > 50 ? candidate.substring(0, 50) : candidate);
      } else if (candidate.length >= 2) {
        return 'UPI Ref ' + candidate;
      }
    }

    // Specific SBI UPI Hyphen Formats:
    // E.g. "UPI-IRCTC TICKETING-PINELABS.11093315@PINEAXIS-UTIB000SETU-..."
    // E.g. "UPI-RMKV FABRICS PRIVATE-RMKVFABRICSPRIVATELT..."
    // E.g. "UPI-HYGREVAR SUPER MARKE-PAYTMQR6BTVVW5@P..."
    // E.g. "UPI-SRI LAKSHMI IYANKAR -LAKSHMIIYAN@TMB..."
    const sbiUpiPattern = /^UPI-([A-Za-z0-9\s&._-]+?)(?:-(?:[A-Za-z0-9._-]+@[A-Za-z0-9._-]+|[A-Za-z0-9]{10,}))/i;
    const sbiMatch = s.match(sbiUpiPattern);
    if (sbiMatch && sbiMatch[1]) {
      let name = sbiMatch[1].trim();
      if (name.length >= 3) {
        return normalizeMerchantName(name.length > 50 ? name.substring(0, 50) : name);
      }
    }

    // Standard UPI clean: e.g. "UPI-HYGREVAR SUPER MARKET", "UPI-Susila P", "UPI-Zepto"
    if (/^UPI[-/]/i.test(s)) {
      let candidate = s.replace(/^UPI[-/]\s*/i, '').replace(/\s*\(Ref#.*\)$/i, '').trim();
      if (candidate.length > 2) {
        return normalizeMerchantName(candidate.length > 50 ? candidate.substring(0, 50) : candidate);
      }
    }

    const upiMatch = s.match(/UPI(?:\/|-)([A-Za-z0-9\s&._-]+?)(?:\/|-|@)/i);
    if (upiMatch && upiMatch[1]) {
      let candidate = upiMatch[1].trim();
      if (candidate.length > 2 && !/^\d+$/.test(candidate) && !/^(DR|CR)$/i.test(candidate)) {
        return normalizeMerchantName(candidate.length > 50 ? candidate.substring(0, 50) : candidate);
      }
    }

    // POS e.g. "POS 4012XXXXXXXX1234 RELIANCE RETAIL"
    const posMatch = s.match(/POS\s+[X0-9]+\s+([A-Za-z0-9\s&._-]+)/i);
    if (posMatch && posMatch[1]) {
      return normalizeMerchantName(posMatch[1].trim());
    }

    // ATM / Bank Charges
    if (/atm\s+pending\s+amc|annual\s+maintenance|card\s+amc/i.test(s)) {
      return 'SBI Debit Card AMC Charge';
    }

    // Strip date prefixes e.g. "27 09 2026 " or "27/09/2026 "
    s = s.replace(/^\d{1,2}[\s/-]\d{1,2}[\s/-]\d{2,4}\s+/, '');

    // Strip "UPI DR " or "UPI CR " prefixes
    s = s.replace(/^UPI\s*(?:DR|CR)\s*/i, '');

    // Strip long reference numbers and bank codes
    s = s.replace(/[\d]{8,}/g, '')
         .replace(/\b(REF|NO|TXN|UTRN|CMS|BIL|IMPS|NEFT|RTGS|NACH|ACH|SEND MONEY|PAYMENTFORV1)\b/gi, '')
         .replace(/[\/\\|*_-]+/g, ' ')
         .replace(/\s+/g, ' ')
         .trim();

    const result = s.length >= 2 ? (s.length > 50 ? s.substring(0, 50) : s) : narration.substring(0, 50);
    return normalizeMerchantName(result);
  }

  // Parse Indian Date Formats (DD/MM/YYYY, DD-MM-YYYY, YYYY-MM-DD, DD-MMM-YY, etc.)
  function parseBankDate(dStr) {
    if (!dStr) return new Date().toISOString().split('T')[0];
    const s = dStr.toString().trim();

    // Match DD/MM/YYYY or DD-MM-YYYY
    const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
    if (dmy) {
      let day = dmy[1].padStart(2, '0');
      let month = dmy[2].padStart(2, '0');
      let year = dmy[3];
      if (year.length === 2) year = '20' + year;
      return `${year}-${month}-${day}`;
    }

    // Match DD-MMM-YYYY or DD MMM YYYY (e.g. 05-Oct-2026 or 05 Oct 2026)
    const monthNames = { jan:'01', feb:'02', mar:'03', apr:'04', may:'05', jun:'06', jul:'07', aug:'08', sep:'09', oct:'10', nov:'11', dec:'12' };
    const dMmmY = s.match(/^(\d{1,2})[\s/-]([A-Za-z]{3})[\s/-](\d{2,4})$/);
    if (dMmmY) {
      let day = dMmmY[1].padStart(2, '0');
      let monKey = dMmmY[2].toLowerCase();
      let month = monthNames[monKey] || '01';
      let year = dMmmY[3];
      if (year.length === 2) year = '20' + year;
      return `${year}-${month}-${day}`;
    }

    // Match YYYY-MM-DD
    const ymd = s.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (ymd) return s;

    return new Date().toISOString().split('T')[0];
  }

  // Clean Indian number string e.g. " 1,450.50 ", " 1450.50 (Dr) "
  function parseAmount(val) {
    if (val === undefined || val === null) return 0;
    let s = val.toString().replace(/,/g, '').replace(/₹/g, '').replace(/[^\d.-]/g, '').trim();
    const num = parseFloat(s);
    return isNaN(num) ? 0 : Math.abs(num);
  }

  // Bank Statement Parser Core
  function processBankStatementRows(rows) {
    if (!rows || rows.length < 2) {
      alert('The uploaded file does not contain valid tabular statement rows.');
      return;
    }

    // 1. Locate Header Row
    let headerRowIdx = -1;
    let detectedBank = 'Standard Statement';
    let dateCol = -1, descCol = -1, debitCol = -1, creditCol = -1, amountCol = -1, typeCol = -1;

    for (let r = 0; r < Math.min(25, rows.length); r++) {
      const row = rows[r].map(c => (c || '').toString().trim().toLowerCase());
      
      // Check bank clues in upper lines or header
      const rowStr = row.join(' ');
      if (rowStr.includes('hdfc')) detectedBank = 'HDFC Bank';
      else if (rowStr.includes('state bank') || rowStr.includes('sbi')) detectedBank = 'State Bank of India (SBI)';
      else if (rowStr.includes('icici')) detectedBank = 'ICICI Bank';
      else if (rowStr.includes('axis')) detectedBank = 'Axis Bank';
      else if (rowStr.includes('kotak')) detectedBank = 'Kotak Mahindra';

      // Look for columns: Date, Narration/Particulars/Description, Withdrawal/Debit, Credit/Deposit
      for (let c = 0; c < row.length; c++) {
        const col = row[c];
        if (dateCol === -1 && (col === 'date' || col.includes('txn date') || col.includes('transaction date') || col.includes('value date'))) {
          dateCol = c;
        }
        if (descCol === -1 && (col.includes('narration') || col.includes('particular') || col.includes('description') || col.includes('details') || col.includes('remarks'))) {
          descCol = c;
        }
        if (debitCol === -1 && (col.includes('debit') || col.includes('withdrawal') || col.includes('dr'))) {
          debitCol = c;
        }
        if (creditCol === -1 && (col.includes('credit') || col.includes('deposit') || col.includes('cr'))) {
          creditCol = c;
        }
        if (amountCol === -1 && (col === 'amount' || col.includes('txn amount'))) {
          amountCol = c;
        }
        if (typeCol === -1 && (col.includes('type') || col.includes('dr/cr'))) {
          typeCol = c;
        }
      }

      if (dateCol !== -1 && (descCol !== -1 || r > 0) && (debitCol !== -1 || amountCol !== -1)) {
        headerRowIdx = r;
        break;
      }
    }

    if (headerRowIdx === -1) {
      // Fallback heuristics: check first 3 columns
      dateCol = 0;
      descCol = 1;
      debitCol = 2;
      headerRowIdx = 0;
    }

    // 2. Extract Debit Transactions
    const extracted = [];
    let totalDebitSum = 0;

    for (let r = headerRowIdx + 1; r < rows.length; r++) {
      const row = rows[r];
      if (!row || row.length <= 1) continue;

      const rawDate = row[dateCol];
      const rawDesc = descCol !== -1 ? (row[descCol] || '') : 'Expense';
      
      let debitAmt = 0;

      if (debitCol !== -1) {
        debitAmt = parseAmount(row[debitCol]);
      } else if (amountCol !== -1) {
        const rawAmt = row[amountCol];
        const rawType = typeCol !== -1 ? (row[typeCol] || '').toLowerCase() : '';
        const rawDescLower = rawDesc.toLowerCase();

        // Check if debit or credit
        if (rawType.includes('cr') || rawDescLower.includes('credit') || rawDescLower.includes('salary') || rawDescLower.includes('cashback')) {
          debitAmt = 0; // Skip credits/deposits
        } else {
          debitAmt = parseAmount(rawAmt);
        }
      }

      // Check if this is a genuine debit expense
      if (debitAmt > 0 && rawDate && rawDate.toString().trim() !== '') {
        let fullDesc = (rawDesc || '').toString().trim();

        // Check if subsequent rows in Excel/CSV are continuation of description (e.g. SBI multi-row cells)
        while (r + 1 < rows.length) {
          const nextRow = rows[r + 1];
          const nextDate = nextRow ? (nextRow[dateCol] || '').toString().trim() : '';
          const nextAmt = debitCol !== -1 ? parseAmount(nextRow[debitCol]) : (amountCol !== -1 ? parseAmount(nextRow[amountCol]) : 0);
          const nextDesc = descCol !== -1 ? (nextRow[descCol] || '').toString().trim() : '';
          // If no date and no amount, but description exists, it's a continuation line!
          if (!nextDate && nextAmt === 0 && nextDesc && !/statement summary|total|closing balance/i.test(nextDesc)) {
            fullDesc += ' ' + nextDesc;
            r++;
          } else {
            break;
          }
        }

        fullDesc = fullDesc.replace(/\s*-\s*-+\s*$/g, '').trim();
        const parsedDate = parseBankDate(rawDate);
        const category = categorizeTransaction(fullDesc);
        const paymentMode = detectPaymentMode(fullDesc);
        const cleanTitle = cleanMerchantTitle(fullDesc);

        extracted.push({
          id: 'stmt_' + Date.now() + '_' + r,
          title: cleanTitle,
          amount: debitAmt,
          category,
          paymentMode,
          date: parsedDate,
          notes: fullDesc
        });

        totalDebitSum += debitAmt;
      }
    }

    if (extracted.length === 0) {
      alert('No debit/expense transactions could be detected. Please make sure the statement contains withdrawal/debit entries.');
      return;
    }

    // Update UI Preview
    parsedExpensesToImport = extracted;
    detectedBankTag.textContent = detectedBank;
    importStatusText.textContent = `Successfully found ${extracted.length} debit transactions`;
    parsedDebitCount.textContent = extracted.length;
    parsedTotalAmount.textContent = `Total: ${formatINR(totalDebitSum)}`;

    importPreviewTableBody.innerHTML = extracted.slice(0, 50).map(item => `
      <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
        <td class="py-1.5 px-3 whitespace-nowrap text-slate-500">${formatDate(item.date)}</td>
        <td class="py-1.5 px-3 max-w-md text-slate-900 dark:text-white font-semibold">
          <div class="break-words">${item.title}</div>
          <div class="text-[10px] text-slate-400 break-words leading-relaxed mt-0.5">${item.notes}</div>
        </td>
        <td class="py-1.5 px-3 whitespace-nowrap">
          <span class="px-2 py-0.5 rounded text-[10px] font-bold" style="background-color: ${CATEGORY_COLORS[item.category]}20; color: ${CATEGORY_COLORS[item.category]};">
            ${CATEGORY_ICONS[item.category]} ${item.category}
          </span>
        </td>
        <td class="py-1.5 px-3 text-right mono font-bold text-rose-500 whitespace-nowrap">${formatINR(item.amount)}</td>
      </tr>
    `).join('');

    importStatusBanner.classList.remove('hidden');
    importPreviewContainer.classList.remove('hidden');
    confirmImportBtn.removeAttribute('disabled');
  }

  // Internal default fallback for SBI password-protected statements
  const SBI_DEFAULT_PDF_PASSWORD = '67668231002';
  const statementPasswordInput = document.getElementById('statementPasswordInput');
  const togglePasswordVisibilityBtn = document.getElementById('togglePasswordVisibilityBtn');
  const passwordEyeIcon = document.getElementById('passwordEyeIcon');

  // Toggle show/hide password
  if (togglePasswordVisibilityBtn && statementPasswordInput) {
    togglePasswordVisibilityBtn.addEventListener('click', () => {
      const isPass = statementPasswordInput.type === 'password';
      statementPasswordInput.type = isPass ? 'text' : 'password';
      if (passwordEyeIcon) {
        passwordEyeIcon.setAttribute('data-lucide', isPass ? 'eye-off' : 'eye');
        if (window.lucide) lucide.createIcons();
      }
    });
  }

  // --- Multi-Format File Upload Handler (PDF, Excel, CSV) ---
  async function handleStatementFile(file) {
    if (!file) return;

    const fileName = file.name.toLowerCase();
    // Use manually entered password if provided, else use default fallback
    const manualPass = statementPasswordInput ? statementPasswordInput.value.trim() : '';
    const password = manualPass || SBI_DEFAULT_PDF_PASSWORD;

    // 1. PDF Statement (e.g. SBI Password Protected PDF)
    if (fileName.endsWith('.pdf')) {
      await parsePdfBankStatement(file, password);
      return;
    }

    // 2. Excel Statement (SBI .xlsx or .xls)
    if (fileName.endsWith('.xlsx') || fileName.endsWith('.xls')) {
      parseExcelBankStatement(file);
      return;
    }

    // 3. CSV / Text Statement
    parseCsvBankStatement(file);
  }

  // Parse CSV
  function parseCsvBankStatement(file) {
    Papa.parse(file, {
      skipEmptyLines: true,
      complete: function(results) {
        processBankStatementRows(results.data);
      },
      error: function(err) {
        alert('Error parsing CSV statement: ' + err.message);
      }
    });
  }

  // Parse Excel (.xlsx / .xls) via SheetJS
  function parseExcelBankStatement(file) {
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const firstSheetName = workbook.SheetNames[0];
        const worksheet = workbook.Sheets[firstSheetName];
        const rows = XLSX.utils.sheet_to_json(worksheet, { header: 1, defval: '' });
        processBankStatementRows(rows);
      } catch (err) {
        console.error('Excel parse error:', err);
        alert('Failed to read Excel file. If it is password protected, please export as CSV/PDF or check file format.');
      }
    };
    reader.readAsArrayBuffer(file);
  }

  // Parse Password-Protected PDF (SBI Format) via PDF.js with Spatial Column Alignment
  async function parsePdfBankStatement(file, password) {
    if (!window.pdfjsLib) {
      alert('PDF Parser engine is still loading. Please try again in a moment.');
      return;
    }

    try {
      const arrayBuffer = await file.arrayBuffer();
      const loadingTask = pdfjsLib.getDocument({
        data: arrayBuffer,
        password: password
      });

      loadingTask.onPassword = function(callback, reason) {
        const pass = prompt('Enter Bank Statement PDF Password:', password || '');
        if (pass) {
          callback(pass);
        } else {
          callback('');
        }
      };

      const pdf = await loadingTask.promise;
      const parsedTransactions = [];
      let detectedBankName = 'Bank Statement (PDF)';

      // Collect all pages' line data
      const allPagesLines = [];

      for (let pageNum = 1; pageNum <= pdf.numPages; pageNum++) {
        const page = await pdf.getPage(pageNum);
        const textContent = await page.getTextContent();
        const items = textContent.items;
        if (!items || items.length === 0) continue;

        // Group text items by Y position (line grouping with 4px tolerance)
        const lineMap = new Map();
        items.forEach(item => {
          if (!item.str || item.str.trim() === '') return;
          const y = Math.round(item.transform[5]);
          let matchedY = null;
          for (const key of lineMap.keys()) {
            if (Math.abs(key - y) <= 4) {
              matchedY = key;
              break;
            }
          }
          if (matchedY === null) {
            matchedY = y;
            lineMap.set(matchedY, []);
          }
          lineMap.get(matchedY).push({
            str: item.str.trim(),
            x: Math.round(item.transform[4]),
            w: Math.round(item.width)
          });
        });

        // Sort lines top to bottom (descending Y)
        const sortedYKeys = Array.from(lineMap.keys()).sort((a, b) => b - a);
        for (const y of sortedYKeys) {
          const lineItems = lineMap.get(y).sort((a, b) => a.x - b.x);
          allPagesLines.push(lineItems);
        }
      }

      // --- STRATEGY 0: Dedicated Google Pay (GPay) Statement Detection & Parser ---
      // Check if document is a Google Pay transaction statement
      const fullDocTextSample = allPagesLines.slice(0, 30).map(l => l.map(it => it.str).join(' ')).join(' ').toLowerCase();

      // --- STRATEGY 0.5: Dedicated HDFC Credit Card Statement Detection & Parser ---
      // Handles HDFC Bank Credit Card statements (e.g. MoneyBack+, Regalia, Millennia, Tata Neu, etc.)
      const isHdfcCreditCardStatement = (fullDocTextSample.includes('hdfc bank') || fullDocTextSample.includes('hdfc')) &&
        (fullDocTextSample.includes('credit card statement') || fullDocTextSample.includes('moneyback') || fullDocTextSample.includes('domestic transaction') || fullDocTextSample.includes('total amount due'));

      if (isHdfcCreditCardStatement) {
        detectedBankName = 'HDFC Credit Card';

        for (let i = 0; i < allPagesLines.length; i++) {
          const lineItems = allPagesLines[i];
          const fullLineText = lineItems.map(it => it.str).join(' ');

          // Check if this line starts a transaction by matching date format DD/MM/YYYY| HH:MM or DD/MM/YYYY
          const dateItem = lineItems.find(it => /^\d{1,2}\/\d{1,2}\/\d{2,4}(?:\|\s*\d{1,2}:\d{2})?$/.test(it.str));

          if (dateItem) {
            // Check for credit indicator (a plus symbol)
            const hasPlus = lineItems.some(it => it.str === '+' || it.str.startsWith('+'));
            
            // Find transaction amount (e.g. 349.00, 1,904.00)
            const amtItem = lineItems.slice().reverse().find(it => /^\d{1,3}(?:,\d{3})*(?:\.\d{2})?$/.test(it.str) && parseFloat(it.str.replace(/,/g, '')) > 0);
            const debitAmt = amtItem ? parseAmount(amtItem.str) : 0;

            // Extract description items (excluding date, amount, currency C, bullet l, + sign)
            const descItems = lineItems.filter(it => 
              it !== dateItem && 
              it !== amtItem && 
              it.str !== 'C' && 
              it.str !== '+' && 
              it.str !== 'l' && 
              it.str !== '|' &&
              it.str !== '₹'
            );
            const rawDesc = descItems.map(it => it.str).join(' ').trim();

            // Extract clean ISO date (e.g. 21/10/2026| 12:11 -> 2026-10-21)
            const cleanDateStr = dateItem.str.split('|')[0].trim();
            const isoDate = parseBankDate(cleanDateStr);

            // Filter only Debits (expenses / purchases / fees / EMIs)
            if (debitAmt > 0 && !hasPlus) {
              const cleanTitle = cleanMerchantTitle(rawDesc);
              const category = categorizeTransaction(rawDesc + ' ' + cleanTitle);
              const paymentMode = detectPaymentMode(rawDesc);

              parsedTransactions.push({
                date: isoDate,
                narration: rawDesc,
                title: cleanTitle,
                category: category,
                paymentMode: paymentMode || 'Credit Card',
                amount: debitAmt,
                isDebit: true
              });
            }
          }
        }
      }
      const isGooglePayStatement = fullDocTextSample.includes('google pay') ||
        (fullDocTextSample.includes('transaction statement') && fullDocTextSample.includes('upi transaction id')) ||
        (fullDocTextSample.includes('paid to') && fullDocTextSample.includes('received from'));

      if (isGooglePayStatement) {
        detectedBankName = 'Google Pay (UPI)';

        // In Google Pay statements, each transaction row typically has:
        // - A Date & Time cell (e.g. "02 Sep, 2026", "08:02 PM")
        // - A Transaction Details block (e.g. "Paid to PRABAKARAN B", "UPI Transaction ID: ...", "Paid by State Bank of India ...")
        // - An Amount cell (e.g. "₹70", "₹447.46", "₹14")
        // Let's parse each transaction block reliably.

        const gpayDateRegex = /^(\d{1,2})\s*([A-Za-z]{3}),?\s*(\d{4})$/;
        const gpayDateOnlyRegex = /\b(\d{1,2})\s+(Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*,?\s+(\d{4})\b/i;

        for (let i = 0; i < allPagesLines.length; i++) {
          const lineItems = allPagesLines[i];
          const lineStr = lineItems.map(it => it.str).join(' ').trim();

          // Check if this line starts a transaction by looking for "DD Mon, YYYY" or "DD Mon YYYY"
          const dateMatch = lineStr.match(gpayDateOnlyRegex);

          if (dateMatch) {
            const rawDateStr = `${dateMatch[1]} ${dateMatch[2]} ${dateMatch[3]}`;
            const isoDate = parseBankDate(rawDateStr);

            // Accumulate transaction lines until the next date or end of block
            let txnLines = [lineStr];
            let j = i + 1;
            while (j < allPagesLines.length) {
              const nextLineStr = allPagesLines[j].map(it => it.str).join(' ').trim();
              if (gpayDateOnlyRegex.test(nextLineStr)) break; // next transaction started
              if (/powered by upi|page \d+ of \d+|transaction statement period|^note:/i.test(nextLineStr)) {
                j++;
                continue;
              }
              txnLines.push(nextLineStr);
              // Stop after finding paid by or 5 lines max
              if (/paid by/i.test(nextLineStr) || txnLines.length >= 6) {
                j++;
                break;
              }
              j++;
            }

            const combinedBlock = txnLines.join(' ');

            // Check if this is an expense ("Paid to ...")
            // Google Pay uses "Paid to <Merchant/Person>" for Debits, "Received from <Person>" for Credits
            const isPaidTo = /\bpaid to\b/i.test(combinedBlock);
            const isReceivedFrom = /\breceived from\b/i.test(combinedBlock);

            // Extract Amount (e.g. ₹70, ₹447.46, or raw number at rightmost)
            let amount = 0;
            const amtMatch = combinedBlock.match(/₹\s*([\d,]+(?:\.\d{1,2})?)/);
            if (amtMatch) {
              amount = parseAmount(amtMatch[1]);
            } else {
              // Try finding numeric value
              const nums = combinedBlock.match(/\b([\d,]+\.\d{2})\b/);
              if (nums) amount = parseAmount(nums[1]);
            }

            if (isPaidTo && amount > 0) {
              // Extract Merchant / Payee name
              let payee = 'Expense';
              const paidToMatch = combinedBlock.match(/paid to\s+([^₹\n\r]+?)(?:\s+upi transaction id|\s+paid by|\s*₹|\s*$)/i);
              if (paidToMatch && paidToMatch[1]) {
                payee = paidToMatch[1].replace(/₹.*$/, '').trim();
              }

              // Extract UPI Transaction ID if available
              let upiId = '';
              const upiMatch = combinedBlock.match(/upi transaction id:\s*(\d+)/i);
              if (upiMatch && upiMatch[1]) {
                upiId = upiMatch[1];
              }

              // Extract Payment Bank if available (e.g. Paid by State Bank of India 7944)
              let bankInfo = '';
              const bankMatch = combinedBlock.match(/paid by\s+([^₹\n\r]+?)(?:\s*note:|\s*₹|\s*$)/i);
              if (bankMatch && bankMatch[1]) {
                bankInfo = bankMatch[1].replace(/note:.*$/i, '').trim();
              }

              // Strip footer disclaimer if it leaked into payee
              payee = payee.replace(/note:.*$/i, '').trim();

              const fullNotes = `${payee}${upiId ? ' | UPI: ' + upiId : ''}${bankInfo ? ' | ' + bankInfo : ''}`;
              const category = categorizeTransaction(`${payee} ${fullNotes}`);

              parsedTransactions.push({
                date: isoDate,
                narration: fullNotes,
                title: payee,
                category: category,
                paymentMode: 'UPI',
                amount: amount,
                isDebit: true
              });
            }

            i = j - 1; // Advance loop to end of current transaction
          }
        }
      }

      // --- STRATEGY 1: Dynamic Header-Based Column Detection (For SBI, HDFC, ICICI, etc.) ---
      // Only execute if not already parsed by dedicated Google Pay parser
      let headerLineIdx = -1;
      let colBounds = { date: null, narration: null, withdrawal: null, deposit: null, balance: null, refno: null, valueDate: null };

      if (parsedTransactions.length === 0) {
        for (let i = 0; i < allPagesLines.length; i++) {
        const lineItems = allPagesLines[i];
        const fullText = lineItems.map(it => it.str).join(' ').toLowerCase();

        const hasDate = /\bdate\b/.test(fullText);
        const hasWithdrawal = /\b(withdrawal|debit|dr|debit\s*amount)\b/.test(fullText);
        const hasNarration = /\b(narration|description|particulars|details|remark)\b/.test(fullText);

        if (hasDate && (hasWithdrawal || hasNarration)) {
          headerLineIdx = i;

          // Record X positions of each detected column header
          // Also check full line text for multi-word headers that PDF.js may split
          const headerFullText = lineItems.map(it => it.str).join(' ').toLowerCase();
          
          for (const item of lineItems) {
            const lStr = item.str.toLowerCase();
            
            // Value Date column (check item or full line context)
            if (/value/.test(lStr) && /value\s*date/.test(headerFullText)) {
              colBounds.valueDate = { x: item.x, w: item.w };
            }
            // Post Date or just Date column (not Value Date)
            if (/\bdate\b/.test(lStr) && !colBounds.date && !/value/.test(lStr)) {
              // Make sure this isn't the "Date" part of "Value Date"
              const isValueDatePart = colBounds.valueDate && Math.abs(item.x - colBounds.valueDate.x) < 60;
              if (!isValueDatePart) {
                colBounds.date = { x: item.x, w: item.w };
              }
            }
            if (/\b(narration|description|particulars|details|remark)\b/.test(lStr)) {
              colBounds.narration = { x: item.x, w: item.w };
            }
            if (/\b(withdrawal|debit)\b/.test(lStr) && !/credit/.test(lStr)) {
              colBounds.withdrawal = { x: item.x, w: item.w };
            }
            if (/\b(deposit|credit)\b/.test(lStr) && !/debit/.test(lStr)) {
              colBounds.deposit = { x: item.x, w: item.w };
            }
            if (/\b(balance|closing)\b/.test(lStr)) {
              colBounds.balance = { x: item.x, w: item.w };
            }
            if (/\b(ref|chq|cheque)\b/.test(lStr)) {
              colBounds.refno = { x: item.x, w: item.w };
            }
          }
          
          // If no separate Date column found but Value Date exists, use Value Date as the date column
          if (!colBounds.date && colBounds.valueDate) {
            colBounds.date = colBounds.valueDate;
          }

          // Detect bank name from earlier lines
          for (let j = 0; j < Math.min(i, 10); j++) {
            const earlyText = allPagesLines[j].map(it => it.str).join(' ').toLowerCase();
            if (earlyText.includes('state bank')) detectedBankName = 'State Bank of India (SBI)';
            else if (earlyText.includes('hdfc')) detectedBankName = 'HDFC Bank';
            else if (earlyText.includes('icici')) detectedBankName = 'ICICI Bank';
            else if (earlyText.includes('axis')) detectedBankName = 'Axis Bank';
            else if (earlyText.includes('kotak')) detectedBankName = 'Kotak Mahindra Bank';
            else if (earlyText.includes('canara')) detectedBankName = 'Canara Bank';
            else if (earlyText.includes('union bank')) detectedBankName = 'Union Bank';
            else if (earlyText.includes('bank of baroda') || earlyText.includes('bob')) detectedBankName = 'Bank of Baroda';
            else if (earlyText.includes('indian bank')) detectedBankName = 'Indian Bank';
            else if (earlyText.includes('pnb') || earlyText.includes('punjab national')) detectedBankName = 'Punjab National Bank';
          }
          break;
        }
      }

      // Helper: assign a cell value to a column based on X proximity
      function getColumnForX(x) {
        const cols = [];
        if (colBounds.date) cols.push({ name: 'date', cx: colBounds.date.x, w: colBounds.date.w });
        if (colBounds.narration) cols.push({ name: 'narration', cx: colBounds.narration.x, w: colBounds.narration.w });
        if (colBounds.withdrawal) cols.push({ name: 'withdrawal', cx: colBounds.withdrawal.x, w: colBounds.withdrawal.w });
        if (colBounds.deposit) cols.push({ name: 'deposit', cx: colBounds.deposit.x, w: colBounds.deposit.w });
        if (colBounds.balance) cols.push({ name: 'balance', cx: colBounds.balance.x, w: colBounds.balance.w });
        if (colBounds.refno) cols.push({ name: 'refno', cx: colBounds.refno.x, w: colBounds.refno.w });
        if (colBounds.valueDate) cols.push({ name: 'valueDate', cx: colBounds.valueDate.x, w: colBounds.valueDate.w });

        if (cols.length === 0) return null;

        // Find nearest column by X center proximity (with tolerance based on column width)
        let bestCol = null;
        let bestDist = Infinity;
        for (const col of cols) {
          const colCenter = col.cx + col.w / 2;
          const dist = Math.abs(x - col.cx);
          const tolerance = Math.max(col.w, 60);
          if (dist < tolerance && dist < bestDist) {
            bestDist = dist;
            bestCol = col.name;
          }
        }
        return bestCol;
      }

      // Parse data rows using dynamic column bounds
      if (headerLineIdx >= 0) {
        let currentTxn = null;

        for (let i = headerLineIdx + 1; i < allPagesLines.length; i++) {
          const lineItems = allPagesLines[i];
          const fullLineText = lineItems.map(it => it.str).join(' ');

          // Skip header repetitions on subsequent pages
          const fullLower = fullLineText.toLowerCase();
          const hasHeaderKeywords = /\b(narration|withdrawal|deposit|description|particulars|details)\b/.test(fullLower);
          const hasDateKeyword = /\bdate\b/.test(fullLower);
          const hasDebitCredit = /\b(debit|credit)\b/.test(fullLower) && /\bdate\b/.test(fullLower);
          if ((hasHeaderKeywords && hasDateKeyword) || hasDebitCredit) {
            continue;
          }

          // Skip summary/footer lines
          const isSummaryLine = /statement summary|closing balance|page no|from\s*:|to\s*:|branch\s*:|total\s*:|carried forward|opening balance/i.test(fullLineText);
          if (isSummaryLine) continue;

          // Check if line starts with a date
          const firstItem = lineItems[0];
          const dateMatch = firstItem ? firstItem.str.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/) : null;
          const dateMatchAlt = firstItem ? firstItem.str.match(/^(\d{1,2})\s*[/-]?\s*([A-Za-z]{3})\s*[/-]?\s*(\d{2,4})$/) : null;

          if ((dateMatch || dateMatchAlt) && (
              (colBounds.date && Math.abs(firstItem.x - colBounds.date.x) < 80) ||
              (colBounds.valueDate && Math.abs(firstItem.x - colBounds.valueDate.x) < 80)
            )) {
            // Flush previous transaction
            if (currentTxn && currentTxn.amount > 0 && currentTxn.isDebit) {
              parsedTransactions.push(currentTxn);
            }

            let rowData = { date: firstItem.str, narration: '', withdrawal: '', deposit: '', balance: '' };

            for (let k = 1; k < lineItems.length; k++) {
              const it = lineItems[k];
              const col = getColumnForX(it.x);
              const isNumeric = /^[\d,]+(?:\.\d{1,2})?$/.test(it.str.replace(/[^\d.,]/g, ''));

              if (col === 'narration') {
                rowData.narration += (rowData.narration ? ' ' : '') + it.str;
              } else if (col === 'withdrawal' && isNumeric) {
                rowData.withdrawal = it.str;
              } else if (col === 'deposit' && isNumeric) {
                rowData.deposit = it.str;
              } else if (col === 'balance' && isNumeric) {
                rowData.balance = it.str;
              } else if (col === 'refno' || col === 'valueDate' || col === 'date') {
                // ignore date/ref columns
              } else if (it.str === '₹' || /^[-–—\s]+$/.test(it.str)) {
                // ignore currency symbol and dash placeholders
              } else if (!isNumeric) {
                // Likely narration text
                rowData.narration += (rowData.narration ? ' ' : '') + it.str;
              }
            }

            // If no withdrawal column was detected in header, try fallback: use numeric items
            if (!colBounds.withdrawal) {
              const numerics = lineItems.filter(it => /^[\d,]+\.\d{2}$/.test(it.str));
              if (numerics.length >= 2) {
                // First number is likely debit/credit, last is balance
                rowData.withdrawal = numerics[0].str;
              }
            }

            const debitAmt = parseAmount(rowData.withdrawal);
            rowData.narration = rowData.narration.replace(/\s*-\s*-+\s*$/g, '').trim();

            currentTxn = {
              date: parseBankDate(rowData.date),
              narration: rowData.narration,
              amount: debitAmt,
              isDebit: debitAmt > 0 && !rowData.deposit
            };

          } else if (currentTxn) {
            // Continuation line: append all text items belonging to transaction
            if (!isSummaryLine) {
              const textOnly = lineItems.filter(it => {
                const isNumeric = /^[\d,]+(?:\.\d{1,2})?$/.test(it.str.replace(/[^\d.,]/g, ''));
                if (colBounds.withdrawal && it.x >= colBounds.withdrawal.x - 20) return false;
                if (colBounds.deposit && it.x >= colBounds.deposit.x - 20) return false;
                if (colBounds.balance && it.x >= colBounds.balance.x - 20) return false;
                if (isNumeric && Math.abs(it.x - (colBounds.balance ? colBounds.balance.x : 500)) < 80) return false;
                if (/^[-–—\s]+$/.test(it.str)) return false;
                return true;
              }).map(it => it.str).join(' ');

              if (textOnly && !/^[\d,]+\.\d{2}$/.test(textOnly.trim())) {
                const cleanCont = textOnly.replace(/\s*-\s*-+\s*$/g, '').trim();
                if (cleanCont) {
                  currentTxn.narration = (currentTxn.narration + ' ' + cleanCont).replace(/\s*-\s*-+\s*$/g, '').trim();
                }
              }
            }
          }
        }

        // Flush last transaction
        if (currentTxn && currentTxn.amount > 0 && currentTxn.isDebit) {
          parsedTransactions.push(currentTxn);
        }
      }
    }

      // --- STRATEGY 2: Fallback text-line based extraction if Strategy 1 found nothing ---
      if (parsedTransactions.length === 0) {
        // Try a simpler approach: scan each line for date + amount patterns
        for (let i = 0; i < allPagesLines.length; i++) {
          const lineItems = allPagesLines[i];
          const fullText = lineItems.map(it => it.str).join(' ');

          // Skip headers/footers
          if (/statement summary|page no|branch\s*:|opening balance/i.test(fullText)) continue;

          // Look for lines starting with a date
          const firstStr = lineItems[0] ? lineItems[0].str : '';
          const dateMatch = firstStr.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/);
          const dateMatchAlt = firstStr.match(/^(\d{1,2})\s*[/-]?\s*([A-Za-z]{3})\s*[/-]?\s*(\d{2,4})$/);

          if (dateMatch || dateMatchAlt) {
            // Collect all numbers in the line
            const numericItems = lineItems.filter(it => /^[\d,]+\.\d{2}$/.test(it.str));
            // Collect narration text (non-date, non-numeric items)
            const narrationItems = lineItems.slice(1).filter(it => !/^[\d,]+\.\d{2}$/.test(it.str));
            const narration = narrationItems.map(it => it.str).join(' ');

            if (numericItems.length >= 2) {
              // If there are 2+ numbers, first could be withdrawal, last is balance
              // Try to detect Dr/Cr indicators in the line
              const fullLower = fullText.toLowerCase();
              const hasCr = /\bcr\b|credit|deposit/i.test(fullLower);

              if (!hasCr) {
                const debitAmt = parseAmount(numericItems[0].str);
                if (debitAmt > 0) {
                  parsedTransactions.push({
                    date: parseBankDate(firstStr),
                    narration: narration.trim(),
                    amount: debitAmt,
                    isDebit: true
                  });
                }
              }
            } else if (numericItems.length === 1) {
              // Single amount - check context for debit indicators
              const fullLower = fullText.toLowerCase();
              const isDebit = /\b(dr|debit|withdrawal|paid|purchase|transfer)\b/i.test(fullLower);
              const isCredit = /\b(cr|credit|deposit|received|refund|salary|cashback)\b/i.test(fullLower);

              if (isDebit && !isCredit) {
                const debitAmt = parseAmount(numericItems[0].str);
                if (debitAmt > 0) {
                  parsedTransactions.push({
                    date: parseBankDate(firstStr),
                    narration: narration.trim(),
                    amount: debitAmt,
                    isDebit: true
                  });
                }
              }
            }
          }
        }
      }

      // Convert extracted transactions to dashboard expense format
      if (parsedTransactions.length > 0) {
        let totalDebitSum = 0;
        const formattedExpenses = parsedTransactions
          .filter(t => {
            if (t.amount <= 0 || !t.isDebit) return false;
            // Explicitly exclude non-expense entries
            const narrLower = (t.narration || '').toLowerCase();
            if (narrLower.includes('interest paid') || 
                narrLower.includes('interest credit') || 
                narrLower.includes('statement summary') ||
                narrLower.includes('closing balance')) {
              return false;
            }
            return true;
          })
          .map((t, idx) => {
            let cleanTitle = t.title ? t.title.replace(/^paid\s+to\s+/i, '').trim() : cleanMerchantTitle(t.narration);
            if (!cleanTitle || cleanTitle === 'Expense') {
              cleanTitle = cleanMerchantTitle(t.narration);
            }
            // Strip any remaining 'Paid to ' prefix
            cleanTitle = cleanTitle.replace(/^paid\s+to\s+/i, '').trim();

            const category = t.category || categorizeTransaction(t.narration);
            const paymentMode = t.paymentMode || detectPaymentMode(t.narration);
            totalDebitSum += t.amount;

            return {
              id: 'stmt_pdf_' + Date.now() + '_' + idx,
              title: cleanTitle,
              amount: t.amount,
              category: category,
              paymentMode: paymentMode,
              date: t.date,
              notes: t.narration.trim()
            };
          });

        if (formattedExpenses.length > 0) {
          parsedExpensesToImport = formattedExpenses;
          detectedBankTag.textContent = detectedBankName;
          importStatusText.textContent = `Successfully extracted ${formattedExpenses.length} debit transactions`;
          parsedDebitCount.textContent = formattedExpenses.length;
          parsedTotalAmount.textContent = `Total: ${formatINR(totalDebitSum)}`;

          importPreviewTableBody.innerHTML = formattedExpenses.slice(0, 50).map(item => `
            <tr class="hover:bg-slate-50/80 dark:hover:bg-slate-800/40">
              <td class="py-1.5 px-3 whitespace-nowrap text-slate-500">${formatDate(item.date)}</td>
              <td class="py-1.5 px-3 max-w-md text-slate-900 dark:text-white font-semibold">
                <div class="break-words">${item.title}</div>
                <div class="text-[10px] text-slate-400 break-words leading-relaxed mt-0.5">${item.notes}</div>
              </td>
              <td class="py-1.5 px-3 whitespace-nowrap">
                <span class="px-2 py-0.5 rounded text-[10px] font-bold" style="background-color: ${CATEGORY_COLORS[item.category]}20; color: ${CATEGORY_COLORS[item.category]};">
                  ${CATEGORY_ICONS[item.category]} ${item.category}
                </span>
              </td>
              <td class="py-1.5 px-3 text-right mono font-bold text-rose-500 whitespace-nowrap">${formatINR(item.amount)}</td>
            </tr>
          `).join('');

          importStatusBanner.classList.remove('hidden');
          importPreviewContainer.classList.remove('hidden');
          confirmImportBtn.removeAttribute('disabled');
          return;
        }
      }

      // Final fallback: nothing detected
      alert('Could not detect debit transactions in this PDF. Please try uploading the statement as Excel (.xlsx) or CSV format for better compatibility.');

    } catch (err) {
      console.error('PDF parsing error:', err);
      if (err.name === 'PasswordException') {
        alert('Incorrect PDF password! Please enter the correct password in the box above.');
      } else {
        alert('Could not unlock or extract PDF: ' + err.message);
      }
    }
  }

  // Modal Open/Close
  function openImportModal() {
    parsedExpensesToImport = [];
    importStatusBanner.classList.add('hidden');
    importPreviewContainer.classList.add('hidden');
    confirmImportBtn.setAttribute('disabled', 'true');
    bankStatementFileInput.value = '';
    importModal.classList.remove('hidden');
    moreMenuDropdown.classList.add('hidden');
  }

  function closeImportModal() {
    importModal.classList.add('hidden');
  }

  openImportModalBtn.addEventListener('click', openImportModal);
  menuImportStatementBtn.addEventListener('click', openImportModal);
  closeImportModalBtn.addEventListener('click', closeImportModal);
  cancelImportBtn.addEventListener('click', closeImportModal);

  // Dropzone click & drag-and-drop
  dropzoneContainer.addEventListener('click', () => bankStatementFileInput.click());
  bankStatementFileInput.addEventListener('change', (e) => {
    if (e.target.files && e.target.files[0]) {
      handleStatementFile(e.target.files[0]);
    }
  });

  dropzoneContainer.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzoneContainer.classList.add('border-emerald-500', 'bg-emerald-500/10');
  });

  dropzoneContainer.addEventListener('dragleave', (e) => {
    e.preventDefault();
    dropzoneContainer.classList.remove('border-emerald-500', 'bg-emerald-500/10');
  });

  dropzoneContainer.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzoneContainer.classList.remove('border-emerald-500', 'bg-emerald-500/10');
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleStatementFile(e.dataTransfer.files[0]);
    }
  });

  // Confirm Import
  confirmImportBtn.addEventListener('click', () => {
    if (parsedExpensesToImport.length === 0) return;

    // Prevent duplicate entries by checking date + amount + title
    let addedCount = 0;
    parsedExpensesToImport.forEach(newExp => {
      const isDuplicate = expenses.some(existing => 
        existing.date === newExp.date && 
        Math.abs(existing.amount - newExp.amount) < 0.01 &&
        existing.title === newExp.title
      );
      if (!isDuplicate) {
        expenses.unshift(newExp);
        addedCount++;
      }
    });

    saveData();
    closeImportModal();
    refreshView();
    alert(`Successfully imported ${addedCount} expenses from your bank statement! (${parsedExpensesToImport.length - addedCount} duplicates skipped)`);
  });

  // --- Live SMS Auto-Sync (Firebase Realtime Database & MacroDroid) ---
  const STORAGE_KEY_SYNC_CONFIG = 'finlytics_sync_config_v1';
  const syncModal = document.getElementById('syncModal');
  const openSyncModalOption = document.getElementById('openSyncModalOption');
  const closeSyncModalBtn = document.getElementById('closeSyncModalBtn');
  const cancelSyncBtn = document.getElementById('cancelSyncBtn');
  const saveSyncConfigBtn = document.getElementById('saveSyncConfigBtn');
  const firebaseDbUrlInput = document.getElementById('firebaseDbUrlInput');
  const firebaseSyncTokenInput = document.getElementById('firebaseSyncTokenInput');
  const syncStatusDot = document.getElementById('syncStatusDot');
  const syncStatusText = document.getElementById('syncStatusText');
  const syncDeviceTag = document.getElementById('syncDeviceTag');
  const macroDroidUrlDisplay = document.getElementById('macroDroidUrlDisplay');
  const testSmsInput = document.getElementById('testSmsInput');
  const testSmsParseBtn = document.getElementById('testSmsParseBtn');

  let firebaseDbInstance = null;
  let firebaseListenerRef = null;

  function loadSyncConfig() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY_SYNC_CONFIG);
      if (raw) return JSON.parse(raw);
    } catch (e) {
      console.warn('Failed to parse sync config', e);
    }
    return { dbUrl: '', token: '' };
  }

  function saveSyncConfig(cfg) {
    localStorage.setItem(STORAGE_KEY_SYNC_CONFIG, JSON.stringify(cfg));
  }

  function updateMacroDroidDisplay(dbUrl, token) {
    if (!macroDroidUrlDisplay) return;
    if (dbUrl && token) {
      const cleanUrl = dbUrl.replace(/\/+$/, '');
      const webhookUrl = `${cleanUrl}/incoming_sms.json?auth=${encodeURIComponent(token)}`;
      macroDroidUrlDisplay.innerHTML = `<strong>URL:</strong> <span class="text-white">${webhookUrl}</span><br><strong>Method:</strong> POST<br><strong>Content Type:</strong> application/json<br><strong>Body:</strong> {"sms": "{sms_body}", "sender": "{sms_number}", "time": "{system_time}"}`;
    } else {
      macroDroidUrlDisplay.textContent = 'Configure Firebase DB URL & Token above to generate phone webhook URL';
    }
  }

  // Smart Transaction & Notification Parser (SBI Bank SMS + GPay / PhonePe / Paytm / Cred Notifications)
  function parseBankSmsText(smsText, sender) {
    if (!smsText || typeof smsText !== 'string') return null;
    const clean = smsText.replace(/[\r\n]+/g, ' ').trim();
    const cleanLower = clean.toLowerCase();
    const senderLower = (sender || '').toLowerCase();

    // Check if source is a UPI payment notification (Google Pay, PhonePe, Paytm, Cred, BHIM, Amazon Pay)
    const isUpiApp = /google|gpay|phonepe|paytm|cred|bhim|amazonpay|upi|yono/i.test(senderLower) ||
                    /paid to|sent to|payment of|upi payment|money sent to|paid successfully/i.test(cleanLower);

    // Check if SMS belongs to SBI Bank or HDFC Bank
    const isBankSender = /sbi|sbin|sbiinb|sbipsg|sbicrd|hdfc|hdfcbk/i.test(senderLower);
    const hasBankKeyword = /\bsbi\b|state bank of india|sbiinb|\batinb\b|sbicard|\bhdfc\b|hdfc bank/i.test(cleanLower);
    
    // Allow either Bank SMS (SBI / HDFC) OR any UPI payment notification (GPay/PhonePe/Paytm/Cred)!
    if (!isUpiApp && !isBankSender && !hasBankKeyword) {
      console.log('Skipping message: Not Bank SMS nor UPI payment app notification.');
      return null;
    }

    // 1. Amount matching (Rs., INR, Rs, ₹)
    const amountMatch = clean.match(/(?:(?:Rs\.?|INR|₹)\s*([\d,]+(?:\.\d{1,2})?)|(?:debited|spent|paid|payment of|sent|txn)\s*(?:by|for|of)?\s*(?:Rs\.?|INR|₹)?\s*([\d,]+(?:\.\d{1,2})?))/i);
    let amount = 0;
    if (amountMatch) {
      const rawAmt = amountMatch[1] || amountMatch[2];
      if (rawAmt) {
        amount = parseFloat(rawAmt.replace(/,/g, ''));
      }
    }

    if (!amount || isNaN(amount) || amount <= 0) {
      return null; // Not an expense or debit message
    }

    // 2. Debit check (must be debit / spend / transfer / payment)
    const isDebit = /debit|debited|spent|paid|withdrawn|purchase|transferred|sent|payment of|successful|txn/i.test(clean);
    const isCredit = /credited|received|refund/i.test(clean);
    if (!isDebit && isCredit) {
      return null; // Ignore credits/deposits
    }

    // 3. Merchant / Recipient extraction
    let merchant = 'UPI Payment';
    // Match common notification & SMS formats: "Paid ₹150 to Swiggy", "Payment of ₹450 to Chai Point", "At *ml9s@ptys by UPI", "debited by... transfer to XYZ"
    const merchantMatch = clean.match(/(?:paid to|transfer to|payment to|sent to|transfered to|to|at|vpa|info)\s+([\*A-Za-z0-9\.\s@_-]{2,30}?)(?=\s+(?:on|ref|upi|by upi|avl|bal|avail|via|using|from|\.|\,|$))/i);
    if (merchantMatch && merchantMatch[1]) {
      merchant = merchantMatch[1].trim();
    } else {
      // Fallback: check if UPI transfer or app notification
      const upiMatch = clean.match(/UPI\/[A-Za-z0-9]+\/([A-Za-z0-9\s]+)/i);
      if (upiMatch && upiMatch[1]) {
        merchant = upiMatch[1].trim();
      }
    }
    // Clean up merchant name
    merchant = merchant.replace(/^(vpa|info|transfer|ref|using|from)\s+/i, '').trim();
    if (merchant.length > 25) merchant = merchant.substring(0, 25);
    if (!merchant) merchant = isUpiApp ? 'UPI Transaction' : (isBankSender ? 'Bank Expense' : 'Expense');

    // 4. Category Prediction
    const lowerSms = clean.toLowerCase();
    let category = 'Others';
    if (/swiggy|zomato|kfc|mcdonald|domino|starbucks|restaurant|cafe|hotel|food|biryani|tea/i.test(lowerSms)) {
      category = 'Food & Dining';
    } else if (/blinkit|zepto|instamart|bigbasket|supermarket|dmart|grocery|vegetable|milk|store|ration/i.test(lowerSms)) {
      category = 'Groceries';
    } else if (/petrol|fuel|hpcl|bpcl|iocl|shell|uber|ola|rapido|irctc|metro|toll|fastag|flight|railway/i.test(lowerSms)) {
      category = 'Travel & Fuel';
    } else if (/bescom|tneb|electricity|bill|recharge|jio|airtel|vi|broadband|wifi|gas|water|lic|insurance|emi/i.test(lowerSms)) {
      category = 'Bills & Utilities';
    } else if (/amazon|flipkart|myntra|ajio|meesho|nykaa|zara|h&m|retail|clothing|mall|shopping/i.test(lowerSms)) {
      category = 'Shopping';
    } else if (/bookmyshow|pvr|inox|netflix|prime|hotstar|spotify|cinema|theatre|game/i.test(lowerSms)) {
      category = 'Entertainment';
    } else if (/pharmacy|apollo|medplus|netmeds|1mg|hospital|clinic|doctor|lab|diagnostics/i.test(lowerSms)) {
      category = 'Health';
    }

    // 5. Payment Mode
    let paymentMode = 'UPI';
    if (/credit\s*card|bank\s*card|rupay/i.test(lowerSms)) {
      paymentMode = /upi/i.test(lowerSms) ? 'UPI (RuPay CC)' : 'Credit Card';
    } else if (/debit\s*card|atm|pos/i.test(lowerSms)) {
      paymentMode = 'Debit Card';
    } else if (/netbanking|inb|neft|rtgs|imps/i.test(lowerSms)) {
      paymentMode = 'NetBanking';
    }

    // 6. Date extraction (or today)
    let expenseDate = new Date().toISOString().split('T')[0];
    const dateMatch = clean.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/);
    if (dateMatch) {
      const p1 = parseInt(dateMatch[1], 10);
      const p2 = parseInt(dateMatch[2], 10);
      let year = parseInt(dateMatch[3], 10);
      if (year < 100) year += 2000;
      // Usually DD-MM-YYYY in India
      const day = p1 <= 31 ? p1 : p2;
      const month = p1 <= 31 ? p2 : p1;
      if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
        expenseDate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
      }
    }

    return {
      id: 'sms_' + Date.now() + '_' + Math.random().toString(36).substring(2, 7),
      title: merchant,
      amount: amount,
      category: category,
      paymentMode: paymentMode,
      date: expenseDate,
      notes: `Auto-synced from SMS: "${clean.length > 60 ? clean.substring(0, 57) + '...' : clean}"`
    };
  }

  function initFirebaseSync() {
    const cfg = loadSyncConfig();
    if (firebaseDbUrlInput) firebaseDbUrlInput.value = cfg.dbUrl || '';
    if (firebaseSyncTokenInput) firebaseSyncTokenInput.value = cfg.token || '';
    updateMacroDroidDisplay(cfg.dbUrl, cfg.token);

    if (!cfg.dbUrl) {
      if (syncStatusDot) syncStatusDot.className = 'w-2.5 h-2.5 rounded-full bg-slate-400';
      if (syncStatusText) syncStatusText.textContent = 'Sync: Offline / Not Configured';
      if (syncDeviceTag) syncDeviceTag.textContent = 'Local Only';
      return;
    }

    try {
      if (typeof firebase === 'undefined') {
        console.warn('Firebase SDK not loaded');
        return;
      }

      // Initialize Firebase App if not already initialized
      if (!firebase.apps.length) {
        firebase.initializeApp({
          databaseURL: cfg.dbUrl
        });
      }

      firebaseDbInstance = firebase.database();
      if (syncStatusDot) syncStatusDot.className = 'w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse';
      if (syncStatusText) syncStatusText.textContent = 'Sync: Live & Listening for Bank SMS';
      if (syncDeviceTag) syncDeviceTag.textContent = 'Google Cloud Active';

      // Detach existing listener if any
      if (firebaseListenerRef) {
        firebaseListenerRef.off();
      }

      // Listen for incoming SMS posted by phone
      firebaseListenerRef = firebaseDbInstance.ref('incoming_sms');

      firebaseListenerRef.limitToLast(5).on('child_added', (snapshot) => {
        const val = snapshot.val();
        if (!val) return;

        // Support string or object format
        const smsContent = typeof val === 'string' ? val : (val.sms || val.text || val.message || '');
        const smsSender = typeof val === 'object' ? (val.sender || val.from || '') : '';
        if (!smsContent) return;

        // Parse SMS content with Strict SBI filter
        const parsed = parseBankSmsText(smsContent, smsSender);
        if (parsed) {
          // Check for duplicate in recent expenses
          const exists = expenses.some(e => 
            e.date === parsed.date && 
            Math.abs(e.amount - parsed.amount) < 0.01 && 
            e.title === parsed.title
          );

          if (!exists) {
            expenses.unshift(parsed);
            saveData();
            refreshView();
            console.log('⚡ Finlytics Live SMS Auto-Logged:', parsed);
          }
        }
      });

    } catch (err) {
      console.error('Firebase sync error:', err);
      if (syncStatusDot) syncStatusDot.className = 'w-2.5 h-2.5 rounded-full bg-rose-500';
      if (syncStatusText) syncStatusText.textContent = 'Sync Error: Check URL or Network';
    }
  }

  // Sync Modal UI Handlers
  function openSyncModal() {
    moreMenuDropdown.classList.add('hidden');
    syncModal.classList.remove('hidden');
    const cfg = loadSyncConfig();
    updateMacroDroidDisplay(cfg.dbUrl, cfg.token);
  }

  function closeSyncModal() {
    syncModal.classList.add('hidden');
  }

  if (openSyncModalOption) openSyncModalOption.addEventListener('click', openSyncModal);
  if (closeSyncModalBtn) closeSyncModalBtn.addEventListener('click', closeSyncModal);
  if (cancelSyncBtn) cancelSyncBtn.addEventListener('click', closeSyncModal);

  if (saveSyncConfigBtn) {
    saveSyncConfigBtn.addEventListener('click', () => {
      const dbUrl = (firebaseDbUrlInput.value || '').trim();
      const token = (firebaseSyncTokenInput.value || '').trim();

      saveSyncConfig({ dbUrl, token });
      updateMacroDroidDisplay(dbUrl, token);
      initFirebaseSync();
      closeSyncModal();
      alert('Google Firebase Live SMS Sync settings saved successfully!');
    });
  }

  if (testSmsParseBtn && testSmsInput) {
    testSmsParseBtn.addEventListener('click', () => {
      const smsText = testSmsInput.value.trim();
      if (!smsText) {
        alert('Please paste a bank SMS first to test parsing!');
        return;
      }

      const parsed = parseBankSmsText(smsText);
      if (!parsed) {
        alert('Could not detect a debit expense in the pasted SMS. Ensure it contains an amount (e.g. Rs 450) and debit keyword.');
        return;
      }

      // Add to expenses
      expenses.unshift(parsed);
      saveData();
      refreshView();
      closeSyncModal();
      alert(`Success! Auto-logged expense:\n• Title: ${parsed.title}\n• Amount: ₹${parsed.amount.toFixed(2)}\n• Category: ${parsed.category}\n• Mode: ${parsed.paymentMode}\n• Date: ${parsed.date}`);
    });
  }

  // Close modals on Esc key
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      closeModal();
      closeBudgetModal();
      closeImportModal();
      if (syncModal) closeSyncModal();
      monthDropdownMenu.classList.add('hidden');
      moreMenuDropdown.classList.add('hidden');
    }
  });

  // --- Mobile Bottom Navigation Listeners ---
  const mobileNavHomeBtn = document.getElementById('mobileNavHomeBtn');
  const mobileNavImportBtn = document.getElementById('mobileNavImportBtn');
  const mobileNavAddBtn = document.getElementById('mobileNavAddBtn');
  const mobileNavSyncBtn = document.getElementById('mobileNavSyncBtn');
  const mobileNavBudgetBtn = document.getElementById('mobileNavBudgetBtn');

  if (mobileNavHomeBtn) {
    mobileNavHomeBtn.addEventListener('click', () => {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }
  if (mobileNavImportBtn) {
    mobileNavImportBtn.addEventListener('click', openImportModal);
  }
  if (mobileNavAddBtn) {
    mobileNavAddBtn.addEventListener('click', openAddModal);
  }
  if (mobileNavSyncBtn) {
    mobileNavSyncBtn.addEventListener('click', openSyncModal);
  }
  if (mobileNavBudgetBtn) {
    mobileNavBudgetBtn.addEventListener('click', openBudgetModal);
  }

  // Clear All Data
  const clearAllDataOption = document.getElementById('clearAllDataOption');
  if (clearAllDataOption) {
    clearAllDataOption.addEventListener('click', () => {
      moreMenuDropdown.classList.add('hidden');
      if (confirm('Are you sure you want to clear all current expenses? You can re-import your bank statement fresh!')) {
        expenses = [];
        saveData();
        refreshView();
        alert('All expenses have been cleared! You can now import your statement fresh.');
      }
    });
  }

  // --- PWA Installation & Service Worker ---
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(err => console.log('SW failed', err));
    });
  }

  // Always show Install App option in the 3-dots menu for mobile users
  if (installAppOption) {
    installAppOption.classList.remove('hidden');
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    if (installAppOption) {
      installAppOption.classList.remove('hidden');
    }
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    console.log('Finly was installed successfully!');
  });

  // Header & Menu Install Button Listeners
  const headerInstallBtn = document.getElementById('headerInstallBtn');

  function triggerPWAInstall() {
    if (deferredPrompt) {
      try {
        deferredPrompt.prompt();
        deferredPrompt.userChoice.then(({ outcome }) => {
          if (outcome === 'accepted') {
            if (headerInstallBtn) headerInstallBtn.classList.add('hidden');
            if (installAppOption) installAppOption.classList.add('hidden');
          }
          deferredPrompt = null;
        });
      } catch (err) {
        console.warn('Install error:', err);
        showManualInstallGuide();
      }
    } else {
      showManualInstallGuide();
    }
  }

  if (headerInstallBtn) {
    headerInstallBtn.addEventListener('click', triggerPWAInstall);
  }

  if (installAppOption) {
    installAppOption.addEventListener('click', () => {
      if (moreMenuDropdown) moreMenuDropdown.classList.add('hidden');
      triggerPWAInstall();
    });
  }

  function showManualInstallGuide() {
    alert(
      "📱 Install Finly on Android 16 / Chrome:\n\n" +
      "1. Tap Chrome's Top-Right 3-Dots (⋮) Menu\n" +
      "2. Select 'Install app' or 'Add to Home screen'\n" +
      "3. Tap 'Install' on the popup dialog!\n\n" +
      "💡 Pro-Tip: If you previously installed an older version, remove/uninstall the old icon from your home screen first."
    );
  }

  // --- App Bootstrap ---
  loadData();
  refreshView();
  initFirebaseSync();

  // 1-Tap Quick Add Expense from Home Screen Shortcut / Widget
  try {
    const urlParams = new URLSearchParams(window.location.search);
    if (urlParams.get('quick_add') === 'true') {
      setTimeout(() => {
        openAddModal();
      }, 150);
    }
  } catch (e) {
    console.warn('URL param check failed', e);
  }

})();
