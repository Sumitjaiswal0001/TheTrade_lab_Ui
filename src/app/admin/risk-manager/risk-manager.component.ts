import { Component, OnInit, ViewChild } from '@angular/core';
import { NgForm } from '@angular/forms';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { ConstantData } from '../../utils/constant-data';
import { LocalService } from '../../utils/local.service';
import { RequestModel, StaffLoginModel } from '../../utils/interface';
declare var $: any;

@Component({
  selector: 'app-risk-manager',
  templateUrl: './risk-manager.component.html',
  styleUrls: ['./risk-manager.component.css']
})
export class RiskManagerComponent implements OnInit {
  dataLoading: boolean = false;
  AccountRuleList: any[] = [];
  TradingAccountList: any[] = [];
  AccountRule: any = {};
  isSubmitted: boolean = false;
  staffLogin: StaffLoginModel = {} as StaffLoginModel;

  constructor(
    private service: AppService,
    private toastr: ToastrService,
    private localService: LocalService
  ) { }

  ngOnInit(): void {
    this.staffLogin = this.localService.getEmployeeDetail();
    this.getTradingAccounts();
    this.getAccountRuleList();
    this.resetForm();
  }

  @ViewChild('formRule') formRule!: NgForm;

  resetForm() {
    this.AccountRule = {
      AccountRuleId: 0,
      TradingAccountId: this.TradingAccountList.length > 0 ? this.TradingAccountList[0].TradingAccountId : 1,
      MaxDailyLossPercent: 5.0,
      MaxOverallDrawdownPercent: 10.0,
      ProfitTargetPercent: 10.0,
      DailyStartingEquity: 100000,
      Status: 1
    };
    if (this.formRule) {
      this.formRule.control.markAsPristine();
      this.formRule.control.markAsUntouched();
    }
    this.isSubmitted = false;
  }

  getTradingAccounts() {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ TradingAccountId: 0, Status: 1 })).toString()
    };
    this.service.getTradingAccountList(obj).subscribe((r1: any) => {
      if (r1.Message === ConstantData.SuccessMessage) {
        this.TradingAccountList = r1.TradingAccountList || [];
      }
    });
  }

  getAccountRuleList() {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ AccountRuleId: 0, Status: 0 })).toString()
    };
    this.dataLoading = true;
    this.service.getAccountRuleList(obj).subscribe((r1: any) => {
      if (r1.Message === ConstantData.SuccessMessage) {
        this.AccountRuleList = r1.AccountRuleList || [];
      } else {
        this.toastr.error(r1.Message);
      }
      this.dataLoading = false;
    }, () => {
      this.toastr.error('Error while loading account risk rules');
      this.dataLoading = false;
    });
  }

  openNewRuleModal() {
    this.resetForm();
    if (this.TradingAccountList.length > 0) {
      this.AccountRule.TradingAccountId = this.TradingAccountList[0].TradingAccountId;
      this.AccountRule.DailyStartingEquity = this.TradingAccountList[0].CurrentEquity;
    }
    $('#modalRule').modal('show');
  }

  editRule(item: any) {
    this.AccountRule = { ...item };
    $('#modalRule').modal('show');
  }

  saveAccountRule() {
    this.isSubmitted = true;
    if (this.formRule.invalid) {
      this.toastr.error('Please fill in all required rule parameters!');
      return;
    }

    this.AccountRule.UpdatedBy = this.staffLogin?.StaffLoginId || 1;
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify(this.AccountRule)).toString()
    };

    this.dataLoading = true;
    this.service.saveAccountRule(obj).subscribe((r1: any) => {
      if (r1.Message === ConstantData.SuccessMessage) {
        this.toastr.success('Risk Rule saved successfully!');
        $('#modalRule').modal('hide');
        this.getAccountRuleList();
        this.resetForm();
      } else {
        this.toastr.error(r1.Message);
      }
      this.dataLoading = false;
    }, () => {
      this.toastr.error('Error while saving account risk rule');
      this.dataLoading = false;
    });
  }

  deleteAccountRule(item: any) {
    if (!confirm(`Delete risk rule for account ${item.AccountName}?`)) {
      return;
    }

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ AccountRuleId: item.AccountRuleId })).toString()
    };

    this.dataLoading = true;
    this.service.deleteAccountRule(obj).subscribe((r1: any) => {
      if (r1.Message === ConstantData.SuccessMessage) {
        this.toastr.success('Rule deleted successfully!');
        this.getAccountRuleList();
      } else {
        this.toastr.error(r1.Message);
      }
      this.dataLoading = false;
    }, () => {
      this.toastr.error('Error while deleting risk rule');
      this.dataLoading = false;
    });
  }
}
