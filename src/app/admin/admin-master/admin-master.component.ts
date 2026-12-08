import { Component, HostListener, Inject, OnInit, ChangeDetectorRef } from '@angular/core';
import { Router } from '@angular/router';
import { AppService } from '../../utils/app.service';
declare var $: any;
import { LocalService } from "../../utils/local.service";
import { ConstantData } from "../../utils/constant-data";
import { ToastrService } from 'ngx-toastr';
import { Status } from '../../utils/enum';
import { RequestModel, StaffLoginModel } from '../../utils/interface';
import { DOCUMENT } from '@angular/common';

import { TranslationService } from '../../utils/translation.service';

@Component({
  selector: 'app-admin-master',
  templateUrl: './admin-master.component.html',
  styleUrls: ['./admin-master.component.css']
})
export class AdminMasterComponent implements OnInit {
  IsMenuShow = true;
  isSidebarCollapsed: boolean = false;
  isMobileSidebarOpen: boolean = false;
  dataLoading: boolean = false;
  staffLogin: StaffLoginModel = {} as StaffLoginModel;
  imageUrl = this.service.getImageUrl();
  screenWidth: any;
  docElm: any;
  isAiCoachOpen: boolean = false;
  isRolesOpen: boolean = false;
  tradingAccounts: any[] = [];
  selectedAccount: any = null;

  // Search Functionality
  searchQuery: string = '';
  isSearchOpen: boolean = false;
  searchResults: any[] = [];
  allSearchItems = [
    { title: 'Dashboard', route: '/admin/admin-dashboard', icon: 'bi-grid-1x2', category: 'Platform' },
    { title: 'Accounts & Brokers (MT5 / Delta Exchange)', route: '/admin/trading-accounts', icon: 'bi-wallet2', category: 'Trading' },
    { title: 'Live Chart (Lightweight + Delta)', route: '/admin/chart-view', icon: 'bi-graph-up-arrow', category: 'Trading' },
    { title: 'Strategy Builder', route: '/admin/strategy-builder', icon: 'bi-diagram-3', category: 'Trading' },
    { title: 'AI Trader Workspace', route: '/admin/ai-workspace', icon: 'bi-cpu-fill', category: 'Trading' },
    { title: 'Contracts & Risk Guard', route: '/admin/risk-manager', icon: 'bi-shield-check', category: 'Trading' },
    { title: 'Journal Overview', route: '/admin/trade-journal', queryParams: { view: 'overview' }, icon: 'bi-calendar3', category: 'Journal' },
    { title: 'Trade Log', route: '/admin/trade-journal', queryParams: { view: 'log' }, icon: 'bi-list-ul', category: 'Journal' },
    { title: 'Trade Notes & Reflections', route: '/admin/reflections', icon: 'bi-chat-square-quote', category: 'Journal' },
    { title: 'Edge Reports', route: '/admin/reports', icon: 'bi-bar-chart-steps', category: 'Journal' },
    { title: 'Pre-Market Playbook', route: '/admin/pre-market', icon: 'bi-book', category: 'Journal' },
    { title: 'Study & Case Studies', route: '/admin/study', icon: 'bi-journal-bookmark', category: 'Journal' },
    { title: 'Trading Goals & Checklists', route: '/admin/goals', icon: 'bi-bullseye', category: 'Journal' },
    { title: 'Journal Analytics', route: '/admin/journal-analytics', icon: 'bi-graph-up', category: 'Journal' },
    { title: 'Trading Models & Settings', route: '/admin/system', icon: 'bi-sliders', category: 'Journal' },
    { title: 'Manage Page Group', route: '/admin/page-group', icon: 'bi-folder', category: 'Roles & Responsibilities' },
    { title: 'Manage Page', route: '/admin/page', icon: 'bi-file-earmark-code', category: 'Roles & Responsibilities' },
    { title: 'Manage Role', route: '/admin/role', icon: 'bi-shield-lock', category: 'Roles & Responsibilities' },
    { title: 'Manage Menu', route: '/admin/menu', icon: 'bi-menu-button-wide', category: 'Roles & Responsibilities' },
    { title: 'Manage Role Menu', route: '/admin/role-menu', icon: 'bi-link-45deg', category: 'Roles & Responsibilities' },
    { title: 'Manage Staff', route: '/admin/staff', icon: 'bi-person-badge', category: 'Roles & Responsibilities' },
    { title: 'Manage Staff Login', route: '/admin/staffLogin', icon: 'bi-person-check', category: 'Roles & Responsibilities' },
    { title: 'Manage Designation', route: '/admin/designation', icon: 'bi-briefcase', category: 'Roles & Responsibilities' },
    { title: 'Manage Department', route: '/admin/department', icon: 'bi-diagram-3', category: 'Roles & Responsibilities' },
    { title: 'Manage Company', route: '/admin/company', icon: 'bi-building', category: 'Roles & Responsibilities' },
    { title: 'Manage State', route: '/admin/state', icon: 'bi-geo-alt', category: 'Roles & Responsibilities' },
    { title: 'Manage City', route: '/admin/city', icon: 'bi-buildings', category: 'Roles & Responsibilities' },
    { title: 'Change Password', route: '/admin/change-password', icon: 'bi-key', category: 'Roles & Responsibilities' },
    { title: 'XAU/USD Gold Spot', route: '/admin/chart-view', icon: 'bi-gem', category: 'Market Symbol' },
    { title: 'EUR/USD Forex', route: '/admin/chart-view', icon: 'bi-currency-euro', category: 'Market Symbol' },
    { title: 'BTC/USDT Crypto', route: '/admin/chart-view', icon: 'bi-currency-bitcoin', category: 'Market Symbol' },
  ];

  // Notification Functionality
  isNotificationsOpen: boolean = false;
  unreadNotificationsCount: number = 6;
  notificationsList: any[] = [
    { id: 1, title: 'MT5 Sync Complete', desc: '82 closed deals reconciled for FundedTraderMarkets #264597', time: '5m ago', icon: 'bi-check-circle-fill text-success', unread: true },
    { id: 2, title: 'Drawdown Buffer Safe', desc: 'Max daily loss remaining: 98.2% headroom ($4,910)', time: '20m ago', icon: 'bi-shield-fill-check text-info', unread: true },
    { id: 3, title: 'Market Stream Live', desc: 'Real-time WebSocket connected for Gold (XAUUSD)', time: '1h ago', icon: 'bi-broadcast text-warning', unread: true },
    { id: 4, title: 'Risk Guard Active', desc: 'Lot size limit rule verified (Max 2.0 lots / position)', time: '2h ago', icon: 'bi-shield-lock text-success', unread: true },
    { id: 5, title: 'Consistency Score Updated', desc: 'Prop firm consistency rating: 84/100 (A+ grade)', time: '4h ago', icon: 'bi-stars text-info', unread: true },
    { id: 6, title: 'Session Summary Ready', desc: 'Review October 2026 performance report in Journal', time: '1d ago', icon: 'bi-file-earmark-text text-light', unread: true }
  ];

  // Language Functionality
  isLanguageOpen: boolean = false;
  currentLanguage: any = { code: 'EN', label: 'English', flag: '🇬🇧' };
  availableLanguages: any[] = [
    { code: 'EN', label: 'English', flag: '🇬🇧' },
    { code: 'ES', label: 'Español', flag: '🇪🇸' },
    { code: 'DE', label: 'Deutsch', flag: '🇩🇪' },
    { code: 'FR', label: 'Français', flag: '🇫🇷' },
    { code: 'HI', label: 'हिन्दी', flag: '🇮🇳' }
  ];

  // Theme Functionality (Day / Night - Default to Day/Light Theme)
  currentTheme: 'dark' | 'light' = 'light';

  constructor(
    @Inject(DOCUMENT) private document: any,
    private localService: LocalService,
    private router: Router,
    private service: AppService,
    private toastr: ToastrService,
    public translationService: TranslationService,
    private cdr: ChangeDetectorRef,
  ) { }

  public t(key: string): string {
    return this.translationService.translate(key);
  }

  ngOnInit(): void {
    this.staffLogin = this.localService.getEmployeeDetail();
    this.screenWidth = window.innerWidth;
    this.docElm = this.document.documentElement;

    // Load saved sidebar state
    try {
      const savedCollapsed = localStorage.getItem('ftm_sidebar_collapsed');
      if (savedCollapsed === 'true') {
        this.isSidebarCollapsed = true;
        this.IsMenuShow = false;
        $('body').addClass('sidebar-collapsed');
        $('body').addClass('toggle-sidebar');
      }
    } catch {}

    // Restore saved theme (persists Day / Night selection across page refresh, default Day / Light)
    try {
      const v2 = localStorage.getItem('mytradelab_theme_v2');
      let savedTheme = localStorage.getItem('mytradelab_theme');
      if (!v2) {
        savedTheme = 'light';
        localStorage.setItem('mytradelab_theme', 'light');
        localStorage.setItem('mytradelab_theme_v2', '1');
      }
      if (savedTheme === 'dark') {
        this.setTheme('dark', false);
      } else {
        this.setTheme('light', false);
      }
    } catch {
      this.setTheme('light', false);
    }

    // Load saved language
    try {
      const savedLang = localStorage.getItem('mytradelab_lang');
      if (savedLang) {
        const parsed = JSON.parse(savedLang);
        if (parsed && parsed.code) {
          this.currentLanguage = parsed;
          this.translationService.setLanguage(parsed.code);
        }
      }
    } catch {}

    // Subscribe to language changes so template interpolations immediately refresh
    this.translationService.currentLang$.subscribe(() => {
      this.cdr.markForCheck();
      setTimeout(() => this.cdr.detectChanges(), 0);
    });

    this.getCompanyList();
    this.loadTradingAccounts();
    this.loadUserMenus();
    window.addEventListener('ftm_permissions_updated', () => {
      this.loadUserMenus();
    });
  }

  userMenuUrls: string[] = [];
  isMenuLoaded: boolean = false;

  loadUserMenus(): void {
    const staff = this.localService.getEmployeeDetail();
    if (!staff || !staff.StaffLoginId) return;

    const req: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ StaffLoginId: staff.StaffLoginId })).toString()
    };

    this.service.getUserMenuList(req).subscribe({
      next: (res: any) => {
        this.isMenuLoaded = true;
        const urls: string[] = [];
        const extractUrls = (list: any[]) => {
          if (!list || !Array.isArray(list)) return;
          for (const item of list) {
            if (item.PageUrl) {
              urls.push(item.PageUrl.trim().toLowerCase());
            }
            if (item.MenuList && item.MenuList.length > 0) {
              extractUrls(item.MenuList);
            }
          }
        };
        extractUrls(res.MenuList || []);
        this.userMenuUrls = urls;
        this.cdr.markForCheck();
        setTimeout(() => this.cdr.detectChanges(), 0);
      },
      error: () => {
        this.isMenuLoaded = true;
      }
    });
  }

  private cleanMenuUrl(url: string): string {
    if (!url) return '';
    return url.trim().toLowerCase().replace(/^\/admin\//, '').replace(/^\//, '');
  }

  hasMenuAccess(url: string): boolean {
    if (!this.isMenuLoaded) return true;
    if (!this.userMenuUrls || this.userMenuUrls.length === 0) return true;
    if (!url) return true;

    const clean = this.cleanMenuUrl(url);

    // 1. Direct exact match (e.g. 'chart-view?tab=ai-brain', 'chart-view?tab=paper', 'system?tab=broker-connections', 'chart-view')
    if (this.userMenuUrls.some(u => this.cleanMenuUrl(u) === clean)) {
      return true;
    }

    // 2. If url has query params (e.g. 'chart-view?tab=ai-brain', 'system?tab=broker-connections'):
    // Sub-features must match their own specific permission.
    // However, for trade-journal views ('trade-journal?view=overview', 'trade-journal?view=log'),
    // grant access if the parent 'trade-journal' is granted.
    if (clean.includes('?')) {
      const base = clean.split('?')[0];
      if (base === 'trade-journal') {
        return this.userMenuUrls.some(u => this.cleanMenuUrl(u) === 'trade-journal');
      }
      return false;
    }

    // 3. For path without query params (e.g. 'chart-view', 'trading-accounts', 'system', 'risk-manager'):
    // Must match an authorized menu item with the exact same cleaned URL
    return this.userMenuUrls.some(u => this.cleanMenuUrl(u) === clean);
  }

  // Search Methods
  onSearchFocus(): void {
    if (!this.searchQuery) {
      this.searchResults = this.allSearchItems.slice(0, 8);
      this.isSearchOpen = true;
    } else {
      this.onSearchInput();
    }
  }

  onSearchInput(): void {
    const q = (this.searchQuery || '').trim().toLowerCase();
    if (!q) {
      this.searchResults = this.allSearchItems.slice(0, 8);
      this.isSearchOpen = true;
      return;
    }
    this.searchResults = this.allSearchItems.filter(item =>
      item.title.toLowerCase().includes(q) || item.category.toLowerCase().includes(q)
    );
    this.isSearchOpen = true;
  }

  selectSearchResult(item: any): void {
    this.isSearchOpen = false;
    this.searchQuery = '';
    this.closeAllDropdowns();
    if (item.queryParams) {
      this.router.navigate([item.route], { queryParams: item.queryParams });
    } else {
      this.router.navigate([item.route]);
    }
  }

  onSearchEnter(): void {
    if (this.searchResults && this.searchResults.length > 0) {
      this.selectSearchResult(this.searchResults[0]);
    }
  }

  @HostListener('window:keydown', ['$event'])
  onGlobalKeydown(e: KeyboardEvent): void {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
      e.preventDefault();
      const input = document.getElementById('ftm-global-search-input') as HTMLInputElement;
      if (input) {
        input.focus();
        this.onSearchFocus();
      }
    }
  }

  closeSearch(): void {
    this.isSearchOpen = false;
  }

  // Notification Methods
  toggleNotifications(): void {
    this.isNotificationsOpen = !this.isNotificationsOpen;
    if (this.isNotificationsOpen) {
      this.isLanguageOpen = false;
      this.isSearchOpen = false;
    }
  }

  markAllNotificationsRead(): void {
    this.unreadNotificationsCount = 0;
    this.notificationsList.forEach(n => n.unread = false);
    this.toastr.success('All notifications marked as read', 'Notifications');
  }

  // Language Methods
  toggleLanguageDropdown(): void {
    this.isLanguageOpen = !this.isLanguageOpen;
    if (this.isLanguageOpen) {
      this.isNotificationsOpen = false;
      this.isSearchOpen = false;
    }
  }

  setLanguage(lang: any): void {
    this.currentLanguage = lang;
    this.isLanguageOpen = false;
    this.translationService.setLanguage(lang.code);
    try {
      localStorage.setItem('mytradelab_lang', JSON.stringify(lang));
    } catch {}
    this.cdr.markForCheck();
    this.cdr.detectChanges();
    this.toastr.info(`Language set to ${lang.label} (${lang.code})`, 'Language');
  }

  // Theme Methods (Day / Night)
  setTheme(theme: 'dark' | 'light', notify: boolean = true): void {
    this.currentTheme = theme;
    try {
      localStorage.setItem('mytradelab_theme', theme);
    } catch {}

    const body = this.document.body;
    const docEl = this.document.documentElement;
    if (theme === 'light') {
      body.classList.remove('theme-dark');
      body.classList.add('theme-light');
      docEl.classList.remove('theme-dark');
      docEl.classList.add('theme-light');
      docEl.setAttribute('data-theme', 'light');
      if (notify) this.toastr.info('Switched to Day Theme (Light Mode)', 'Appearance');
    } else {
      body.classList.remove('theme-light');
      body.classList.add('theme-dark');
      docEl.classList.remove('theme-light');
      docEl.classList.add('theme-dark');
      docEl.setAttribute('data-theme', 'dark');
      if (notify) this.toastr.info('Switched to Midnight Quant Theme (Dark Mode)', 'Appearance');
    }
    
    // Broadcast theme change event so charts and child components synchronize immediately
    window.dispatchEvent(new CustomEvent('mytradelab-theme-changed', { detail: { theme } }));
    setTimeout(() => window.dispatchEvent(new Event('resize')), 100);
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as HTMLElement;
    if (!target) return;
    if (!target.closest('.ftm-header-search')) {
      this.isSearchOpen = false;
    }
    if (!target.closest('.ftm-lang-pill') && !target.closest('.ftm-header-dropdown')) {
      this.isLanguageOpen = false;
    }
    if (!target.closest('.nav-icon') && !target.closest('.ftm-notifications-dropdown')) {
      this.isNotificationsOpen = false;
    }
  }

  // Sidebar Toggle Methods (Responsive to page margins & resizing)
  toggleSidebarCollapse(): void {
    const body = this.document.body;
    if (window.innerWidth < 992) {
      // Mobile & Tablet drawer mode
      this.isMobileSidebarOpen = !this.isMobileSidebarOpen;
      if (this.isMobileSidebarOpen) {
        body.classList.add('mobile-sidebar-open');
        $('body').addClass('mobile-sidebar-open');
      } else {
        body.classList.remove('mobile-sidebar-open');
        $('body').removeClass('mobile-sidebar-open');
      }
    } else {
      // Desktop collapsed/expanded mode
      this.isSidebarCollapsed = !this.isSidebarCollapsed;
      this.IsMenuShow = !this.isSidebarCollapsed;
      try {
        localStorage.setItem('ftm_sidebar_collapsed', String(this.isSidebarCollapsed));
      } catch {}

      if (this.isSidebarCollapsed) {
        body.classList.add('sidebar-collapsed');
        body.classList.add('toggle-sidebar');
      } else {
        body.classList.remove('sidebar-collapsed');
        body.classList.remove('toggle-sidebar');
      }
    }

    // Trigger instant layout recalculation for charts and tables
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 200);
  }

  closeMobileSidebar(): void {
    this.isMobileSidebarOpen = false;
    this.document.body.classList.remove('mobile-sidebar-open');
    $('body').removeClass('mobile-sidebar-open');
    setTimeout(() => {
      window.dispatchEvent(new Event('resize'));
    }, 150);
  }

  closeAllDropdowns(): void {
    this.isNotificationsOpen = false;
    this.isLanguageOpen = false;
    this.isSearchOpen = false;
  }

  @HostListener('document:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    // ⌘K or Ctrl+K to focus search
    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
      event.preventDefault();
      const input = this.document.getElementById('ftm-global-search-input') as HTMLInputElement;
      if (input) {
        input.focus();
        input.select();
      }
    }
    // Escape to close dropdowns, search, and AI Coach popup
    if (event.key === 'Escape') {
      this.closeAllDropdowns();
      if (this.isAiCoachOpen) {
        this.closeAiCoachDrawer();
      }
    }
  }

  toggleRolesMenu(): void {
    this.isRolesOpen = !this.isRolesOpen;
  }

  openAiCoachDrawer(): void {
    this.isAiCoachOpen = true;
  }

  closeAiCoachDrawer(): void {
    this.isAiCoachOpen = false;
    this.cdr.detectChanges();
  }

  loadTradingAccounts(): void {
    const request: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ Status: 1 })).toString()
    };
    this.service.getTradingAccountList(request).subscribe({
      next: (res: any) => {
        if (res && res.TradingAccountList && res.TradingAccountList.length > 0) {
          this.tradingAccounts = res.TradingAccountList;
          this.selectedAccount = this.tradingAccounts[0];
        }
      },
      error: () => {}
    });
  }

  Company: any = {};
  getCompanyList(): void {
    var request: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ Status: Status.Active })).toString()
    };
    this.service.getCompanyList(request).subscribe(r1 => {
      let response = r1 as any;
      if (response && response.Message == ConstantData.SuccessMessage && response.CompanyList && response.CompanyList.length > 0) {
        this.Company = response.CompanyList[0];
      }
    }, () => {});
  }

  @HostListener('window:resize', ['$event'])
  onResize(event: any): void {
    this.screenWidth = window.innerWidth;
    if (this.screenWidth >= 992 && this.isMobileSidebarOpen) {
      this.closeMobileSidebar();
    }
  }

  checkSideNav(): void {
    if (window.innerWidth < 992 || this.screenWidth < 992) {
      this.closeMobileSidebar();
    }
  }

  hideSideBar(): void {
    this.toggleSidebarCollapse();
  }

  logOut(): void {
    this.localService.removeAuthToken();
    this.localService.removeEmployeeDetail();
    this.router.navigate(['/admin-login']);
  }
}
