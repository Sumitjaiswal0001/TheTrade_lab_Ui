import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { AdminLoginComponent } from './admin/admin-login/admin-login.component';
import { PageNotFoundComponent } from './component/page-not-found/page-not-found.component';
import { AdminMasterComponent } from './admin/admin-master/admin-master.component';
import { AdminDashboardComponent } from './admin/admin-dashboard/admin-dashboard.component';
import { DesignationComponent } from './admin/designation/designation.component';
import { DepartmentComponent } from './admin/department/department.component';
import { StaffComponent } from './admin/staff/staff.component';
import { StaffLoginComponent } from './admin/staff-login/staff-login.component';
import { PageGroupComponent } from './admin/page-group/page-group.component';
import { PageComponent } from './admin/page/page.component';
import { MenuComponent } from './admin/menu/menu.component';
import { RoleComponent } from './admin/role/role.component';
import { RoleMenuComponent } from './admin/role-menu/role-menu.component';
import { StateComponent } from './admin/state/state.component';
import { CityComponent } from './admin/city/city.component';
import { ChangePasswordComponent } from './admin/change-password/change-password.component';
import { CompanyComponent } from './admin/company/company.component';
import { TradingAccountsComponent } from './admin/trading-accounts/trading-accounts.component';
import { TradeJournalComponent } from './admin/trade-journal/trade-journal.component';
import { TradeReportsComponent } from './admin/trade-reports/trade-reports.component';
import { RiskManagerComponent } from './admin/risk-manager/risk-manager.component';
import { ChartViewComponent } from './admin/chart-view/chart-view.component';
import { JournalAnalyticsComponent } from './features/journal/journal-analytics.component';
import { PreMarketPlanComponent } from './admin/pre-market/pre-market.component';
import { ReflectionsComponent } from './admin/reflections/reflections.component';
import { StudyComponent } from './admin/study/study.component';
import { GoalsComponent } from './admin/goals/goals.component';
import { SystemSettingsComponent } from './admin/system-settings/system-settings.component';
import { StrategyBuilderComponent } from './admin/strategy-builder/strategy-builder.component';
import { AiTraderWorkspaceComponent } from './admin/ai-trader-workspace/ai-trader-workspace.component';
import { AuthGuard } from './utils/auth.guard';

const routes: Routes = [
  { path: '', redirectTo: '/admin-login', pathMatch: 'full' },
  { path: 'admin-login', component: AdminLoginComponent },
  {
    path: 'admin',
    component: AdminMasterComponent,
    canActivate: [AuthGuard],
    children: [
      { path: '', redirectTo: 'admin-dashboard', pathMatch: 'full' },
      { path: 'admin-dashboard', component: AdminDashboardComponent },
      { path: 'pre-market', component: PreMarketPlanComponent },
      { path: 'pre_market', redirectTo: 'pre-market', pathMatch: 'full' },
      { path: 'trade-journal', component: TradeJournalComponent },
      { path: 'trade_journal', redirectTo: 'trade-journal', pathMatch: 'full' },
      { path: 'journal', redirectTo: 'trade-journal', pathMatch: 'full' },
      { path: 'reports', component: TradeReportsComponent },
      { path: 'trade-reports', component: TradeReportsComponent },
      { path: 'trade_reports', redirectTo: 'reports', pathMatch: 'full' },
      { path: 'journal/reports', redirectTo: 'reports', pathMatch: 'full' },
      { path: 'journal_reports', redirectTo: 'reports', pathMatch: 'full' },
      { path: 'reflections', component: ReflectionsComponent },
      { path: 'study', component: StudyComponent },
      { path: 'goals', component: GoalsComponent },
      { path: 'system', component: SystemSettingsComponent },
      { path: 'trading-accounts', component: TradingAccountsComponent },
      { path: 'accounts', redirectTo: 'trading-accounts', pathMatch: 'full' },
      { path: 'brokers', redirectTo: 'trading-accounts', pathMatch: 'full' },
      { path: 'broker-connections', redirectTo: 'trading-accounts', pathMatch: 'full' },
      { path: 'exchange-connections', redirectTo: 'trading-accounts', pathMatch: 'full' },
      { path: 'risk-manager', component: RiskManagerComponent },
      { path: 'strategy-builder', component: StrategyBuilderComponent },
      { path: 'ai-workspace', component: AiTraderWorkspaceComponent },
      { path: 'strategies', redirectTo: 'strategy-builder', pathMatch: 'full' },
      { path: 'chart-view', component: ChartViewComponent },
      { path: 'live-chart', redirectTo: 'chart-view', pathMatch: 'full' },
      { path: 'journal-analytics', component: JournalAnalyticsComponent },
      { path: 'journal_analytics', redirectTo: 'journal-analytics', pathMatch: 'full' },
      { path: 'backtest-studio', redirectTo: 'chart-view', pathMatch: 'full' },
      { path: 'replay-studio', redirectTo: 'chart-view', pathMatch: 'full' },
      { path: 'replay', redirectTo: 'chart-view', pathMatch: 'full' },
      { path: 'designation', component: DesignationComponent },
      { path: 'department', component: DepartmentComponent },
      { path: 'staff', component: StaffComponent },
      { path: 'staffLogin', component: StaffLoginComponent },
      { path: 'staff-login', redirectTo: 'staffLogin', pathMatch: 'full' },
      { path: 'staff_login', redirectTo: 'staffLogin', pathMatch: 'full' },
      { path: 'page-group', component: PageGroupComponent },
      { path: 'page_group', redirectTo: 'page-group', pathMatch: 'full' },
      { path: 'page', component: PageComponent },
      { path: 'menu', component: MenuComponent },
      { path: 'role', component: RoleComponent },
      { path: 'roles', redirectTo: 'role', pathMatch: 'full' },
      { path: 'roles-responsibilities', redirectTo: 'role', pathMatch: 'full' },
      { path: 'roles_responsibilities', redirectTo: 'role', pathMatch: 'full' },
      { path: 'role-menu', component: RoleMenuComponent },
      { path: 'role_menu', redirectTo: 'role-menu', pathMatch: 'full' },
      { path: 'role-menu/:id', component: RoleMenuComponent },
      { path: 'state', component: StateComponent },
      { path: 'city', component: CityComponent },
      { path: 'change-password', component: ChangePasswordComponent },
      { path: 'company', component: CompanyComponent },
    ],
  },
  { path: 'page-not-found', component: PageNotFoundComponent },
  { path: '**', component: PageNotFoundComponent },
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule],
})
export class AppRoutingModule {}
