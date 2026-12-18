import { Injectable, Optional } from '@angular/core';
import { HttpClient, HttpHeaders } from "@angular/common/http";
import { ConstantData } from './constant-data';
import { LocalService } from './local.service';

@Injectable({
  providedIn: 'root'
})
export class AppService {
  private readonly apiUrl: string = ConstantData.getApiUrl();
  private readonly baseUrl: string = ConstantData.getBaseUrl();

  private get headers(): HttpHeaders {
    let headerObj: { [key: string]: string } = {
      'AppKey': ConstantData.getAdminKey()
    };
    try {
      const token = this.localService?.getAuthToken();
      if (token) {
        headerObj['Authorization'] = `Bearer ${token}`;
      }
    } catch {
      // Safe fallback if local storage is unavailable
    }
    return new HttpHeaders(headerObj);
  }

  constructor(
    private http: HttpClient,
    @Optional() private localService?: LocalService
  ) {
  }

  getImageUrl(): string {
    return ConstantData.getBaseUrl();
  }

  resolveImageUrl(url?: string | null): string {
    if (!url) return '';
    const trimmed = url.trim();
    if (
      trimmed.startsWith('data:') ||
      trimmed.startsWith('http://') ||
      trimmed.startsWith('https://') ||
      trimmed.startsWith('blob:')
    ) {
      return trimmed;
    }
    const base = ConstantData.getBaseUrl().replace(/\/+$/, '');
    const path = trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
    return `${base}${path}`;
  }

  // District
  getDistrictList(obj: any) {
    return this.http.post(this.apiUrl + "District/DistrictList", obj, { headers: this.headers })
  }

  saveDistrict(obj: any) {
    return this.http.post(this.apiUrl + "District/saveDistrict", obj, { headers: this.headers })
  }

  deleteDistrict(obj: any) {
    return this.http.post(this.apiUrl + "District/deleteDistrict", obj, { headers: this.headers })
  }

  // Company
  getCompanyList(obj: any) {
    return this.http.post(this.apiUrl + "Company/CompanyList", obj, { headers: this.headers })
  }

  saveCompany(obj: any) {
    return this.http.post(this.apiUrl + "Company/saveCompany", obj, { headers: this.headers })
  }

  deleteCompany(obj: any) {
    return this.http.post(this.apiUrl + "Company/deleteCompany", obj, { headers: this.headers })
  }

  // Designation 
  getDesignationList(obj: any) {
    return this.http.post(this.apiUrl + "Designation/DesignationList", obj, { headers: this.headers })
  }

  saveDesignation(obj: any) {
    return this.http.post(this.apiUrl + "Designation/saveDesignation", obj, { headers: this.headers })
  }

  deleteDesignation(obj: any) {
    return this.http.post(this.apiUrl + "Designation/deleteDesignation", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  //Department
  getDepartmentList(obj: any) {
    return this.http.post(this.apiUrl + "Department/DepartmentList", obj, { headers: this.headers })
  }

  saveDepartment(obj: any) {
    return this.http.post(this.apiUrl + "Department/saveDepartment", obj, { headers: this.headers })
  }

  deleteDepartment(obj: any) {
    return this.http.post(this.apiUrl + "Department/deleteDepartment", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  // Staff
  getStaffList(obj: any) {
    return this.http.post(this.apiUrl + "Staff/StaffList", obj, { headers: this.headers })
  }

  saveStaff(obj: any) {
    return this.http.post(this.apiUrl + "Staff/saveStaff", obj, { headers: this.headers })
  }

  deleteStaff(obj: any) {
    return this.http.post(this.apiUrl + "Staff/deleteStaff", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  // Staff Login
  StaffLogin(obj: any) {
    return this.http.post(this.apiUrl + "StaffLogin/StaffLogin", obj, { headers: this.headers })
  }

  getStaffLoginList(obj: any) {
    return this.http.post(this.apiUrl + "StaffLogin/StaffLoginList", obj, { headers: this.headers })
  }

  saveStaffLogin(obj: any) {
    return this.http.post(this.apiUrl + "StaffLogin/saveStaffLogin", obj, { headers: this.headers })
  }

  deleteStaffLogin(obj: any) {
    return this.http.post(this.apiUrl + "StaffLogin/deleteStaffLogin", obj, { headers: this.headers })
  }

  changePassword(obj: any) {
    return this.http.post(this.apiUrl + "StaffLogin/changePassword", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  //PageGroup
  getPageGroupList(obj: any) {
    return this.http.post(this.apiUrl + "PageGroup/PageGroupList", obj, { headers: this.headers })
  }

  savePageGroup(obj: any) {
    return this.http.post(this.apiUrl + "PageGroup/savePageGroup", obj, { headers: this.headers })
  }

  deletePageGroup(obj: any) {
    return this.http.post(this.apiUrl + "PageGroup/deletePageGroup", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  //Page
  getPageList(obj: any) {
    return this.http.post(this.apiUrl + "Page/PageList", obj, { headers: this.headers })
  }

  savePage(obj: any) {
    return this.http.post(this.apiUrl + "Page/savePage", obj, { headers: this.headers })
  }

  deletePage(obj: any) {
    return this.http.post(this.apiUrl + "Page/deletePage", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  //Menu
  getUserMenuList(obj: any) {
    return this.http.post(this.apiUrl + "Menu/UserMenuList", obj, { headers: this.headers })
  }

  validiateMenu(obj: any) {
    return this.http.post(this.apiUrl + "Menu/ValidiateMenu", obj, { headers: this.headers })
  }

  getMenuList(obj: any) {
    return this.http.post(this.apiUrl + "Menu/MenuList", obj, { headers: this.headers })
  }

  saveMenu(obj: any) {
    return this.http.post(this.apiUrl + "Menu/saveMenu", obj, { headers: this.headers })
  }

  deleteMenu(obj: any) {
    return this.http.post(this.apiUrl + "Menu/deleteMenu", obj, { headers: this.headers })
  }

  menuUp(obj: any) {
    return this.http.post(this.apiUrl + "Menu/MenuUp", obj, { headers: this.headers })
  }

  menuDown(obj: any) {
    return this.http.post(this.apiUrl + "Menu/MenuDown", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  //Role
  getRoleList(obj: any) {
    return this.http.post(this.apiUrl + "Role/RoleList", obj, { headers: this.headers })
  }

  saveRole(obj: any) {
    return this.http.post(this.apiUrl + "Role/saveRole", obj, { headers: this.headers })
  }

  deleteRole(obj: any) {
    return this.http.post(this.apiUrl + "Role/deleteRole", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  //RoleMenu
  getRoleMenuList(obj: any) {
    return this.http.post(this.apiUrl + "RoleMenu/AllRoleMenuList", obj, { headers: this.headers })
  }

  saveRoleMenu(obj: any) {
    return this.http.post(this.apiUrl + "RoleMenu/saveRoleMenu", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  //StaffLoginRole
  getStaffLoginRoleList(obj: any) {
    return this.http.post(this.apiUrl + "StaffLoginRole/StaffLoginRoleList", obj, { headers: this.headers })
  }

  saveStaffLoginRole(obj: any) {
    return this.http.post(this.apiUrl + "StaffLoginRole/saveStaffLoginRole", obj, { headers: this.headers })
  }

  deleteStaffLoginRole(obj: any) {
    return this.http.post(this.apiUrl + "StaffLoginRole/deleteStaffLoginRole", obj, { headers: this.headers })
  }

  //State
  getStateList(obj: any) {
    return this.http.post(this.apiUrl + "State/StateList", obj, { headers: this.headers })
  }

  saveState(obj: any) {
    return this.http.post(this.apiUrl + "State/saveState", obj, { headers: this.headers })
  }

  deleteState(obj: any) {
    return this.http.post(this.apiUrl + "State/deleteState", obj, { headers: this.headers })
  }

  /* ---------------------------------------------------------------------- */

  //City
  getCityList(obj: any) {
    return this.http.post(this.apiUrl + "City/CityList", obj, { headers: this.headers })
  }

  saveCity(obj: any) {
    return this.http.post(this.apiUrl + "City/saveCity", obj, { headers: this.headers })
  }

  deleteCity(obj: any) {
    return this.http.post(this.apiUrl + "City/deleteCity", obj, { headers: this.headers })
  }

  /* ---------------------- MyTradeLab Journal & Risk ---------------------- */

  // TradingAccount
  getTradingAccountList(obj: any) {
    return this.http.post(this.apiUrl + "TradingAccount/TradingAccountList", obj, { headers: this.headers });
  }

  saveTradingAccount(obj: any) {
    return this.http.post(this.apiUrl + "TradingAccount/saveTradingAccount", obj, { headers: this.headers });
  }

  deleteTradingAccount(obj: any) {
    return this.http.post(this.apiUrl + "TradingAccount/deleteTradingAccount", obj, { headers: this.headers });
  }

  // Trade
  getTradeList(obj: any) {
    return this.http.post(this.apiUrl + "Trade/TradeList", obj, { headers: this.headers });
  }

  saveTrade(obj: any) {
    return this.http.post(this.apiUrl + "Trade/saveTrade", obj, { headers: this.headers });
  }

  deleteTrade(obj: any) {
    return this.http.post(this.apiUrl + "Trade/deleteTrade", obj, { headers: this.headers });
  }

  bulkImportTrades(obj: any) {
    return this.http.post(this.apiUrl + "Trade/BulkImportTrades", obj, { headers: this.headers });
  }

  uploadTradeCsv(formData: FormData) {
    return this.http.post(this.apiUrl + "Trade/UploadCsv", formData, { headers: this.headers });
  }

  // AccountRule
  getAccountRuleList(obj: any) {
    return this.http.post(this.apiUrl + "AccountRule/AccountRuleList", obj, { headers: this.headers });
  }

  saveAccountRule(obj: any) {
    return this.http.post(this.apiUrl + "AccountRule/saveAccountRule", obj, { headers: this.headers });
  }

  deleteAccountRule(obj: any) {
    return this.http.post(this.apiUrl + "AccountRule/deleteAccountRule", obj, { headers: this.headers });
  }

  // Multi-User Registration
  register(obj: any) {
    return this.http.post(this.apiUrl + "StaffLogin/Register", obj, { headers: this.headers });
  }

  // MarketData Backend Relay
  getMarketDataTimeSeries(obj: any) {
    return this.http.post(this.apiUrl + "MarketData/TimeSeries", obj, { headers: this.headers });
  }

  getMarketDataStatus() {
    return this.http.post(this.apiUrl + "MarketData/Status", {}, { headers: this.headers });
  }

  // Analytics Engine
  getAnalyticsDashboard(obj: any) {
    return this.http.post(this.apiUrl + "Analytics/DashboardMetrics", obj, { headers: this.headers });
  }

  // Strategy Builder & Backtest
  runBacktest(obj: any) {
    return this.http.post(this.apiUrl + "Backtest/Run", obj, { headers: this.headers });
  }

  // AI Coaching (Local Ollama / Google Gemini)
  analyzeJournal(obj: any) {
    return this.http.post(this.apiUrl + "AiCoaching/AnalyzeJournal", obj, { headers: this.headers });
  }

  // MetaTrader 5 Direct Bridge
  mt5Login(obj: any) {
    return this.http.post(this.apiUrl + "Mt5/Login", obj, { headers: this.headers });
  }

  mt5Sync(obj: any) {
    return this.http.post(this.apiUrl + "Mt5/Sync", obj, { headers: this.headers });
  }

  getMt5Positions(obj: any) {
    return this.http.post(this.apiUrl + "Mt5/OpenPositions", obj, { headers: this.headers });
  }

  getMt5Status() {
    return this.http.get(this.apiUrl + "Mt5/Status", { headers: this.headers });
  }

  getMt5AutoDetect(accountNumber?: string) {
    const url = accountNumber ? `${this.apiUrl}Mt5/AutoDetect?accountNumber=${encodeURIComponent(accountNumber)}` : `${this.apiUrl}Mt5/AutoDetect`;
    return this.http.get(url, { headers: this.headers });
  }

  /* ---------------------- MT5 MetaApi Cloud Integration ---------------------- */

  connectMetaApiAccount(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/ConnectAccount", obj, { headers: this.headers });
  }

  getMetaApiAccounts(obj: any = {}) {
    return this.http.post(this.apiUrl + "MetaApi/Accounts", obj, { headers: this.headers });
  }

  getMetaApiAccountDetails(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/AccountDetails", obj, { headers: this.headers });
  }

  getMetaApiConnectionStatus(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/ConnectionStatus", obj, { headers: this.headers });
  }

  deployMetaApiAccount(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/DeployAccount", obj, { headers: this.headers });
  }

  disconnectMetaApiAccount(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/DisconnectAccount", obj, { headers: this.headers });
  }

  syncMetaApiAccount(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/Sync", obj, { headers: this.headers });
  }

  getMetaApiSyncStatus(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/SyncStatus", obj, { headers: this.headers });
  }

  getMetaApiSyncHistory(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/SyncHistory", obj, { headers: this.headers });
  }

  getMetaApiPositions(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/Positions", obj, { headers: this.headers });
  }

  getMetaApiOrders(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/Orders", obj, { headers: this.headers });
  }

  getMetaApiHistoricalDeals(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/HistoricalDeals", obj, { headers: this.headers });
  }

  getMetaApiConsolidatedTrades(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/ConsolidatedTrades", obj, { headers: this.headers });
  }

  getMetaApiTradeDetails(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/TradeDetails", obj, { headers: this.headers });
  }

  getMetaApiAccountSnapshots(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/AccountSnapshots", obj, { headers: this.headers });
  }

  getMetaApiAnalytics(obj: any) {
    return this.http.post(this.apiUrl + "MetaApi/Analytics", obj, { headers: this.headers });
  }

  /* ---------------------- Delta Exchange Integration ---------------------- */

  testDeltaConnection(obj: any) {
    return this.http.post(this.apiUrl + "DeltaExchange/TestConnection", obj, { headers: this.headers });
  }

  connectDeltaAccount(obj: any) {
    return this.http.post(this.apiUrl + "DeltaExchange/ConnectAccount", obj, { headers: this.headers });
  }

  getDeltaAccounts(obj: any = {}) {
    return this.http.post(this.apiUrl + "DeltaExchange/Accounts", obj, { headers: this.headers });
  }

  getDeltaAccountDetails(obj: any) {
    return this.http.post(this.apiUrl + "DeltaExchange/AccountDetails", obj, { headers: this.headers });
  }

  disconnectDeltaAccount(obj: any) {
    return this.http.post(this.apiUrl + "DeltaExchange/DisconnectAccount", obj, { headers: this.headers });
  }

  syncDeltaAccount(obj: any) {
    return this.http.post(this.apiUrl + "DeltaExchange/Sync", obj, { headers: this.headers });
  }

  getDeltaPositions(obj: any) {
    return this.http.post(this.apiUrl + "DeltaExchange/Positions", obj, { headers: this.headers });
  }

  getLiveDeltaPositions(obj: any) {
    return this.http.post(this.apiUrl + "DeltaExchange/LivePositions", obj, { headers: this.headers });
  }

  getDeltaFills(obj: any) {
    return this.http.post(this.apiUrl + "DeltaExchange/Fills", obj, { headers: this.headers });
  }

  /* ---------------------- Gemini AI Trade Review & Behavioral Coach ---------------------- */

  analyzeTradeWithGemini(tradeId: number) {
    return this.http.post(this.apiUrl + `ai/analyze-trade/${tradeId}`, {}, { headers: this.headers });
  }

  getWeeklyDebrief() {
    return this.http.post(this.apiUrl + "ai/weekly-debrief", {}, { headers: this.headers });
  }

  queryAiJournal(query: string, accountId?: number, conversationHistory?: any[], context?: { symbol?: string; timeframe?: string; strategyId?: number; providerPreference?: string }) {
    const payload = {
      Query: query,
      AccountId: accountId || null,
      Symbol: context?.symbol || null,
      Timeframe: context?.timeframe || null,
      StrategyId: context?.strategyId || null,
      ProviderPreference: context?.providerPreference || null,
      ConversationHistory: conversationHistory || []
    };
    return this.http.post(this.apiUrl + "ai/chat", payload, { headers: this.headers });
  }

  /* ---------------------- MyTradeLab AI Trader Clone (Read-Only) ---------------------- */

  getAiSafetyStatus() {
    return this.http.get(this.apiUrl + "ai-trader/safety-status", { headers: this.headers });
  }

  getPersonalBrainProfile(tradingAccountId?: number) {
    const qs = tradingAccountId && tradingAccountId > 0 ? `?tradingAccountId=${tradingAccountId}` : '';
    return this.http.get(this.apiUrl + "ai-trader/brain-profile" + qs, { headers: this.headers });
  }

  getTradingDna(tradingAccountId?: number) {
    const qs = tradingAccountId && tradingAccountId > 0 ? `?tradingAccountId=${tradingAccountId}` : '';
    return this.http.get(this.apiUrl + "ai-trader/trading-dna" + qs, { headers: this.headers });
  }

  findSimilarHistoricalSetups(query: any, tradingAccountId?: number) {
    const qs = tradingAccountId && tradingAccountId > 0 ? `?tradingAccountId=${tradingAccountId}` : '';
    return this.http.post(this.apiUrl + "ai-trader/similar-setups" + qs, query, { headers: this.headers });
  }

  scanIndependentMarkets(symbols?: string[], timeframe: string = 'M15') {
    return this.http.post(this.apiUrl + "ai-trader/market-scan", { Symbols: symbols || null, Timeframe: timeframe }, { headers: this.headers });
  }

  analyzeChartWithAiAnalyst(payload: any) {
    return this.http.post(this.apiUrl + "ai-trader/chart-analyst", payload, { headers: this.headers });
  }

  validateSetupWithAi(payload: any) {
    return this.http.post(this.apiUrl + "ai-trader/validate-setup", payload, { headers: this.headers });
  }

  evaluateDecisionRisk(payload: any) {
    return this.http.post(this.apiUrl + "ai-trader/evaluate-risk", payload, { headers: this.headers });
  }

  monitorGuardianOpenTrades(tradingAccountId?: number) {
    const qs = tradingAccountId && tradingAccountId > 0 ? `?tradingAccountId=${tradingAccountId}` : '';
    return this.http.post(this.apiUrl + "ai-trader/guardian/monitor" + qs, {}, { headers: this.headers });
  }

  getLiveAiIntelligence(params?: { symbol?: string; timeframe?: string; tradingAccountId?: number; symbols?: string[]; requireFreshFeed?: boolean }) {
    const query: string[] = [];
    if (params?.symbol) query.push(`symbol=${encodeURIComponent(params.symbol)}`);
    if (params?.timeframe) query.push(`timeframe=${encodeURIComponent(params.timeframe)}`);
    if (params?.tradingAccountId && params.tradingAccountId > 0) query.push(`tradingAccountId=${params.tradingAccountId}`);
    if (params?.symbols && params.symbols.length > 0) query.push(`symbols=${encodeURIComponent(params.symbols.join(','))}`);
    if (params?.requireFreshFeed) query.push(`requireFreshFeed=true`);
    const qs = query.length > 0 ? '?' + query.join('&') : '';
    return this.http.get(this.apiUrl + "ai-trader/live-intelligence" + qs, { headers: this.headers });
  }

  getLiveAiAlerts() {
    return this.http.get(this.apiUrl + "ai-trader/alerts", { headers: this.headers });
  }

  getHistoricalSetupIntelligence(tradingAccountId?: number, symbol?: string, setupName?: string) {
    const params: string[] = [];
    if (tradingAccountId && tradingAccountId > 0) params.push(`tradingAccountId=${tradingAccountId}`);
    if (symbol) params.push(`symbol=${encodeURIComponent(symbol)}`);
    if (setupName) params.push(`setupName=${encodeURIComponent(setupName)}`);
    const qs = params.length > 0 ? '?' + params.join('&') : '';
    return this.http.get(this.apiUrl + "ai-trader/setups-intelligence" + qs, { headers: this.headers });
  }

  getStrategyDiscovery(tradingAccountId?: number) {
    const qs = tradingAccountId && tradingAccountId > 0 ? `?tradingAccountId=${tradingAccountId}` : '';
    return this.http.get(this.apiUrl + "ai-trader/strategy-discovery" + qs, { headers: this.headers });
  }

  getAiLearningDashboard(tradingAccountId?: number) {
    const qs = tradingAccountId && tradingAccountId > 0 ? `?tradingAccountId=${tradingAccountId}` : '';
    return this.http.get(this.apiUrl + "ai-trader/learning-dashboard" + qs, { headers: this.headers });
  }

  getAiTradingMemory() {
    return this.http.get(this.apiUrl + "ai-trader/memory", { headers: this.headers });
  }

  addAiMemoryFeedback(entry: { Category: string; Symbol?: string; Timeframe?: string; Title: string; Notes?: string; OutcomeTag?: string }) {
    return this.http.post(this.apiUrl + "ai-trader/memory/feedback", entry, { headers: this.headers });
  }

  getDecisionComparisons(tradingAccountId?: number) {
    const qs = tradingAccountId && tradingAccountId > 0 ? `?tradingAccountId=${tradingAccountId}` : '';
    return this.http.get(this.apiUrl + "ai-trader/decision-comparisons" + qs, { headers: this.headers });
  }

  recordDecisionOutcome(payload: { AnalysisId?: string; TradeId?: number; ActualOutcome?: string; RealizedNetProfit?: number; RealizedRMultiple?: number }) {
    return this.http.post(this.apiUrl + "ai-trader/decision-comparisons/record-outcome", payload, { headers: this.headers });
  }

  askLivePositionGuardian(tradingAccountId?: number, productSymbol?: string) {
    const payload = {
      TradingAccountId: tradingAccountId || null,
      ProductSymbol: productSymbol || null
    };
    return this.http.post(this.apiUrl + "ai/live-guardian", payload, { headers: this.headers });
  }

  getLiveAiTradePlan(payload: any) {
    return this.http.post(this.apiUrl + "ai/live-trade-plan", payload, { headers: this.headers });
  }

  /* ---------------------- Professional Trading Platform Services ---------------------- */

  // Trading Account Name Update
  updateAccountName(obj: any) {
    return this.http.post(this.apiUrl + "TradingAccount/UpdateAccountName", obj, { headers: this.headers });
  }

  // Pre-Market Plan
  getPlanList(obj: any) {
    return this.http.post(this.apiUrl + "PreMarketPlan/PlanList", obj, { headers: this.headers });
  }

  savePlan(obj: any) {
    return this.http.post(this.apiUrl + "PreMarketPlan/savePlan", obj, { headers: this.headers });
  }

  deletePlan(obj: any) {
    return this.http.post(this.apiUrl + "PreMarketPlan/deletePlan", obj, { headers: this.headers });
  }

  // Reflection
  getReflectionList(obj: any) {
    return this.http.post(this.apiUrl + "Reflection/ReflectionList", obj, { headers: this.headers });
  }

  saveReflection(obj: any) {
    return this.http.post(this.apiUrl + "Reflection/saveReflection", obj, { headers: this.headers });
  }

  deleteReflection(obj: any) {
    return this.http.post(this.apiUrl + "Reflection/deleteReflection", obj, { headers: this.headers });
  }

  // Study
  getStudyList(obj: any) {
    return this.http.post(this.apiUrl + "Study/StudyList", obj, { headers: this.headers });
  }

  saveStudyEntry(obj: any) {
    return this.http.post(this.apiUrl + "Study/saveStudyEntry", obj, { headers: this.headers });
  }

  deleteStudyEntry(obj: any) {
    return this.http.post(this.apiUrl + "Study/deleteStudyEntry", obj, { headers: this.headers });
  }

  // Goals
  getGoalList(obj: any) {
    return this.http.post(this.apiUrl + "Goal/GoalList", obj, { headers: this.headers });
  }

  saveGoal(obj: any) {
    return this.http.post(this.apiUrl + "Goal/saveGoal", obj, { headers: this.headers });
  }

  deleteGoal(obj: any) {
    return this.http.post(this.apiUrl + "Goal/deleteGoal", obj, { headers: this.headers });
  }

  toggleGoalChecklistItem(obj: any) {
    return this.http.post(this.apiUrl + "Goal/toggleChecklistItem", obj, { headers: this.headers });
  }

  // System
  getSystemModels() {
    return this.http.get(this.apiUrl + "System/GetModels", { headers: this.headers });
  }

  saveSystemModel(obj: any) {
    return this.http.post(this.apiUrl + "System/SaveModel", obj, { headers: this.headers });
  }

  deleteSystemModel(obj: any) {
    return this.http.post(this.apiUrl + "System/DeleteModel", obj, { headers: this.headers });
  }

  getSystemCriteria(category: string = "") {
    return this.http.get(this.apiUrl + "System/GetCriteria?category=" + encodeURIComponent(category), { headers: this.headers });
  }

  saveSystemCriterion(obj: any) {
    return this.http.post(this.apiUrl + "System/SaveCriterion", obj, { headers: this.headers });
  }

  deleteSystemCriterion(obj: any) {
    return this.http.post(this.apiUrl + "System/DeleteCriterion", obj, { headers: this.headers });
  }

  exportSystemBackup(tradingAccountId: number = 0) {
    return this.http.get(this.apiUrl + "System/ExportBackup?tradingAccountId=" + tradingAccountId, { headers: this.headers });
  }

  // Liquidity Strategy Intelligence Engine
  getStrategyList() {
    return this.http.get(this.apiUrl + "strategy/list", { headers: this.headers });
  }

  getStrategyById(id: number) {
    return this.http.get(this.apiUrl + "strategy/" + id, { headers: this.headers });
  }

  saveStrategy(payload: any) {
    return this.http.post(this.apiUrl + "strategy/save", payload, { headers: this.headers });
  }

  duplicateStrategy(id: number) {
    return this.http.post(this.apiUrl + "strategy/" + id + "/duplicate", {}, { headers: this.headers });
  }

  toggleStrategyActive(id: number) {
    return this.http.post(this.apiUrl + "strategy/" + id + "/toggle-active", {}, { headers: this.headers });
  }

  deleteStrategy(id: number) {
    return this.http.delete(this.apiUrl + "strategy/" + id, { headers: this.headers });
  }

  validateLiveStrategy(payload: any) {
    return this.http.post(this.apiUrl + "strategy/validate-live", payload, { headers: this.headers });
  }

  // SQL-Backed Chart Drawings Persistence
  getChartDrawings(symbol: string, timeframe: string = "M15") {
    return this.http.get(`${this.apiUrl}drawings?symbol=${encodeURIComponent(symbol)}&timeframe=${encodeURIComponent(timeframe)}`, { headers: this.headers });
  }

  saveChartDrawingsBatch(symbol: string, drawings: any[], timeframe: string = "M15") {
    return this.http.post(`${this.apiUrl}drawings/save-batch`, { symbol, timeframe, drawings }, { headers: this.headers });
  }

  clearChartDrawings(symbol: string) {
    return this.http.delete(`${this.apiUrl}drawings/clear?symbol=${encodeURIComponent(symbol)}`, { headers: this.headers });
  }

  // Automated Liquidity Strategy Backtesting
  runLiquidityBacktest(payload: any) {
    return this.http.post(`${this.apiUrl}Backtest/RunLiquidityStrategy`, payload, { headers: this.headers });
  }

  getBacktestHistory(strategyId?: number) {
    const q = strategyId ? `?strategyId=${strategyId}` : '';
    return this.http.get(`${this.apiUrl}Backtest/History${q}`, { headers: this.headers });
  }

  getBacktestRunDetails(runId: string) {
    return this.http.get(`${this.apiUrl}Backtest/RunDetails?runId=${encodeURIComponent(runId)}`, { headers: this.headers });
  }

  // Daily Automated Performance Reports
  getDailyReportsHistory(limit: number = 10) {
    return this.http.get(`${this.apiUrl}reports/daily/history?limit=${limit}`, { headers: this.headers });
  }

  generateDailyReport(payload: any = {}) {
    return this.http.post(`${this.apiUrl}reports/daily/generate`, payload, { headers: this.headers });
  }

  getAiMonthlyReport(year?: number, month?: number, accountId?: number) {
    const params: string[] = [];
    if (year) params.push(`year=${year}`);
    if (month) params.push(`month=${month}`);
    if (accountId && accountId > 0) params.push(`accountId=${accountId}`);
    const q = params.length ? `?${params.join('&')}` : '';
    return this.http.get(`${this.apiUrl}ai/monthly-report${q}`, { headers: this.headers });
  }
}
