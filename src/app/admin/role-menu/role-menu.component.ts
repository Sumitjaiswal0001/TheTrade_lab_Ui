import { Component, ViewChild, ChangeDetectorRef } from '@angular/core';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { ConstantData } from '../../utils/constant-data';
import { LocalService } from '../../utils/local.service';
import { Status } from '../../utils/enum';
import { LoadDataService } from '../../utils/load-data.service';
import { NgForm } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { ActionModel, RequestModel, StaffLoginModel } from '../../utils/interface';
import { TranslationService } from '../../utils/translation.service';
declare var $: any;

@Component({
  selector: 'app-role-menu',
  templateUrl: './role-menu.component.html',
  styleUrls: ['./role-menu.component.css']
})
export class RoleMenuComponent {

  dataLoading: boolean = false;
  RoleMenu: any = {};
  isSubmitted: boolean = false;
  PageSizes = ConstantData.PageSizes;
  RoleList: any[] = [];
  AllRoleMenuList: any[] = [];
  filterRole: any[] = [];
  action: ActionModel = {} as ActionModel;
  staffLogin: StaffLoginModel = {} as StaffLoginModel;
  Search: any = null;
  StatusList = this.loadData.GetEnumList(Status);

  constructor(
    private service: AppService,
    private toastr: ToastrService,
    private localService: LocalService,
    private loadData: LoadDataService,
    private route: ActivatedRoute,
    private router: Router,
    public translationService: TranslationService,
    private cdr: ChangeDetectorRef
  ) { }

  t(key: string): string {
    return this.translationService.translate(key);
  }

  ngOnInit(): void {
    this.staffLogin = this.localService.getEmployeeDetail();
    this.validiateMenu();
    this.getRoleList();
    this.translationService.currentLang$.subscribe(() => {
      this.cdr.markForCheck();
      this.cdr.detectChanges();
    });
    this.route.paramMap.subscribe((params1: any) => {
      var id = params1.get('id');
      if (id) {
        this.RoleMenu.RoleId = id;
        this.getRoleMenuList({ id: id });
      }
    });
  }

  validiateMenu() {
    var urls = this.router.url.split("/");
    var obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ Url: `/${urls[1]}` + `/${urls[2]}`, StaffLoginId: this.staffLogin.StaffLoginId })).toString()
    }
    this.dataLoading = true;
    this.service.validiateMenu(obj).subscribe((response: any) => {
      this.action = this.loadData.validiateMenu(response, this.toastr, this.router);
      this.dataLoading = false;
    }, (err => {
      this.toastr.error("Error while fetching records");
      this.dataLoading = false;
    }));
  }

  @ViewChild('formRoleMenu') formRoleMenu: NgForm;
  resetForm() {
    this.RoleMenu = {};
    this.AllRoleMenuList = [];
    if (this.formRoleMenu) {
      this.formRoleMenu.control.markAsPristine();
      this.formRoleMenu.control.markAsUntouched();
    }
    this.isSubmitted = false;
    this.filterRoleList(null);
  }

  filterRoleList(value: any) {
    if (value) {
      const filterValue = value.toLowerCase();
      this.filterRole = this.RoleList.filter((option: any) => option.RoleTitle.toLowerCase().includes(filterValue));
    } else {
      this.filterRole = this.RoleList;
    }
  }

  getRoleList() {
    var obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({})).toString()
    }
    this.dataLoading = true;
    this.service.getRoleList(obj).subscribe(r1 => {
      let response = r1 as any;
      if (response.Message == ConstantData.SuccessMessage) {
        this.RoleList = response.RoleList || [];
        this.filterRoleList(null);
        if (this.RoleMenu.RoleId) {
          const r = this.RoleList.find(x => x.RoleId == this.RoleMenu.RoleId);
          if (r) this.RoleMenu.RoleTitle = r.RoleTitle;
        } else if (this.RoleList.length > 0) {
          // Auto-select first role so it doesn't stay empty
          this.RoleMenu.RoleId = this.RoleList[0].RoleId;
          this.RoleMenu.RoleTitle = this.RoleList[0].RoleTitle;
          this.getRoleMenuList({ id: this.RoleMenu.RoleId });
        }
      } else {
        this.toastr.error(response.Message);
      }
      this.dataLoading = false;
    }, (err => {
      this.toastr.error("Error while fetching Role list");
      this.dataLoading = false;
    }));
  }

  selectAllMenu(pageGroup: any) {
    if (!pageGroup?.RoleMenuList) return;
    pageGroup.RoleMenuList.forEach((e1: any) => {
      if (pageGroup.IsSelectAll) {
        e1.IsSelected = true;
        e1.CanEdit = true;
        e1.CanDelete = true;
        e1.CanCreate = true;
      } else {
        e1.IsSelected = false;
        e1.CanEdit = false;
        e1.CanDelete = false;
        e1.CanCreate = false;
      }
    });
  }

  selectMenu(e1: any) {
    if (e1.IsSelected) {
      e1.CanEdit = true;
      e1.CanDelete = true;
      e1.CanCreate = true;
    } else {
      e1.CanEdit = false;
      e1.CanDelete = false;
      e1.CanCreate = false;
    }
  }

  getRoleMenuList(option: any) {
    const roleId = option?.id || option?.RoleId || (typeof option === 'number' ? option : null);
    if (roleId) {
      this.RoleMenu.RoleId = roleId;
    }
    if (this.RoleList && this.RoleList.length > 0 && this.RoleMenu.RoleId) {
      const r = this.RoleList.find(x => x.RoleId == this.RoleMenu.RoleId);
      if (r) this.RoleMenu.RoleTitle = r.RoleTitle;
    }

    var obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ RoleId: this.RoleMenu.RoleId, Status: 1 })).toString()
    }
    this.dataLoading = true;
    this.service.getRoleMenuList(obj).subscribe(r1 => {
      let response = r1 as any;
      if (response.Message == ConstantData.SuccessMessage) {
        this.AllRoleMenuList = response.AllRoleMenuList || [];
        // Sync IsSelectAll for each pageGroup
        this.AllRoleMenuList.forEach((pageGroup: any) => {
          if (pageGroup.RoleMenuList && pageGroup.RoleMenuList.length > 0) {
            pageGroup.IsSelectAll = pageGroup.RoleMenuList.every((m: any) => m.IsSelected);
          }
        });
      } else {
        this.toastr.error(response.Message);
      }
      this.dataLoading = false;
    }, (err => {
      this.toastr.error("Error while fetching records");
      this.dataLoading = false;
    }));
  }

  saveRoleMenu() {
    var RoleMenuList: any[] = [];
    this.AllRoleMenuList.forEach((e1: any) => {
      e1.RoleMenuList.forEach((e2: any) => {
        RoleMenuList.push(e2);
      });
    });

    var obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({
        RoleId: this.RoleMenu.RoleId,
        StaffLoginId: this.staffLogin.StaffLoginId,
        RoleMenuList: RoleMenuList
      })).toString()
    }
    this.dataLoading = true;
    this.service.saveRoleMenu(obj).subscribe(r1 => {
      let response = r1 as any;
      if (response.Message == ConstantData.SuccessMessage) {
        this.toastr.success("Role menu saved successfully");
        try {
          window.dispatchEvent(new CustomEvent('ftm_permissions_updated'));
        } catch {}
        // Refresh permissions list for the current role without clearing the form
        this.getRoleMenuList({ id: this.RoleMenu.RoleId });
      } else {
        this.toastr.error(response.Message);
        this.dataLoading = false;
      }
    }, (err => {
      this.toastr.error("Error while saving record");
      this.dataLoading = false;
    }));
  }
}
