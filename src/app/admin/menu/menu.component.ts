import { Component, OnInit, ViewChild } from '@angular/core';
import { NgForm } from '@angular/forms';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { AppService } from '../../utils/app.service';
import { ConstantData } from '../../utils/constant-data';
import { Status } from '../../utils/enum';
import { ActionModel, RequestModel, StaffLoginModel } from '../../utils/interface';
import { LoadDataService } from '../../utils/load-data.service';
import { LocalService } from '../../utils/local.service';

declare var $: any;
declare var bootstrap: any;

export interface MenuIconOption {
  label: string;
  iconClass: string;
}

@Component({
  selector: 'app-menu',
  templateUrl: './menu.component.html',
  styleUrls: ['./menu.component.css']
})
export class MenuComponent implements OnInit {
  dataLoading: boolean = false;
  MenuList: any[] = [];
  Menu: any = { Status: 1, ParentMenuId: null };
  isSubmitted: boolean = false;
  StatusList = this.loadData.GetEnumList(Status);
  filterPage: any[] = [];
  PageList: any[] = [];
  action: ActionModel = {} as ActionModel;
  staffLogin: StaffLoginModel = {} as StaffLoginModel;
  Search: string = '';

  expandedMenuIds: { [menuId: number]: boolean } = {};
  showIconPicker: boolean = false;
  menuToDelete: any = null;
  private editingOriginalHasChildren: boolean = false;

  readonly quickIcons: MenuIconOption[] = [
    { label: 'Dashboard', iconClass: 'bi bi-grid-1x2' },
    { label: 'Wallet', iconClass: 'bi bi-wallet2' },
    { label: 'Chart', iconClass: 'bi bi-graph-up-arrow' },
    { label: 'Strategy', iconClass: 'bi bi-diagram-3' },
    { label: 'AI / CPU', iconClass: 'bi bi-cpu' },
    { label: 'Shield', iconClass: 'bi bi-shield-check' },
    { label: 'Lock / Roles', iconClass: 'bi bi-shield-lock' },
    { label: 'Calendar', iconClass: 'bi bi-calendar3' },
    { label: 'List', iconClass: 'bi bi-list-ul' },
    { label: 'Reports', iconClass: 'bi bi-bar-chart-steps' },
    { label: 'Journal', iconClass: 'bi bi-journal-bookmark' },
    { label: 'Notes', iconClass: 'bi bi-chat-square-quote' },
    { label: 'Book', iconClass: 'bi bi-book' },
    { label: 'Goals', iconClass: 'bi bi-bullseye' },
    { label: 'Settings', iconClass: 'bi bi-sliders' },
    { label: 'Menu', iconClass: 'bi bi-menu-button-wide' },
    { label: 'Folder', iconClass: 'bi bi-folder' },
    { label: 'Page', iconClass: 'bi bi-file-earmark-code' },
    { label: 'Users', iconClass: 'bi bi-people' },
    { label: 'Key', iconClass: 'bi bi-key' }
  ];

  @ViewChild('formMenu') formMenu!: NgForm;

  constructor(
    private service: AppService,
    private toastr: ToastrService,
    private localService: LocalService,
    private loadData: LoadDataService,
    private router: Router
  ) {}

  ngOnInit(): void {
    this.staffLogin = this.localService.getEmployeeDetail();
    this.validiateMenu();
    this.getMenuList();
    this.getPageList();
  }

  validiateMenu(): void {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({
        Url: this.router.url,
        StaffLoginId: this.staffLogin.StaffLoginId
      })).toString()
    };
    this.dataLoading = true;
    this.service.validiateMenu(obj).subscribe(
      (response: any) => {
        this.action = this.loadData.validiateMenu(response, this.toastr, this.router);
        this.dataLoading = false;
      },
      () => {
        this.toastr.error('Error while fetching menu permissions');
        this.dataLoading = false;
      }
    );
  }

  get filteredMenuList(): any[] {
    const term = (this.Search || '').trim().toLowerCase();
    if (!term) {
      return this.MenuList;
    }

    return this.MenuList
      .map((menu: any) => {
        const parentMatches = this.matchesSearch(menu, term);
        const children = Array.isArray(menu.MenuList) ? menu.MenuList : [];
        const matchingChildren = children.filter((sub: any) => this.matchesSearch(sub, term));

        if (parentMatches) {
          return { ...menu, MenuList: children };
        }
        if (matchingChildren.length > 0) {
          return { ...menu, MenuList: matchingChildren };
        }
        return null;
      })
      .filter((item: any) => item !== null);
  }

  get totalParentMenus(): number {
    return this.MenuList.length;
  }

  get totalSubMenus(): number {
    return this.MenuList.reduce((sum: number, m: any) => sum + (m.MenuList ? m.MenuList.length : 0), 0);
  }

  get totalMenusCount(): number {
    return this.totalParentMenus + this.totalSubMenus;
  }

  get availableParentOptions(): any[] {
    if (!this.Menu?.MenuId) {
      return this.MenuList;
    }
    // Prevent selecting itself as parent or moving a parent that already has submenus
    if (this.editingOriginalHasChildren) {
      return [];
    }
    return this.MenuList.filter((m: any) => m.MenuId !== this.Menu.MenuId);
  }

  get canChangeParent(): boolean {
    return !this.editingOriginalHasChildren;
  }

  get isSearchActive(): boolean {
    return (this.Search || '').trim().length > 0;
  }

  private matchesSearch(menuItem: any, term: string): boolean {
    const title = (menuItem.MenuTitle || '').toLowerCase();
    const pageName = (menuItem.PageName || '').toLowerCase();
    const pageUrl = (this.getPageUrl(menuItem.PageId) || '').toLowerCase();
    return title.includes(term) || pageName.includes(term) || pageUrl.includes(term);
  }

  getPageUrl(pageId: number | null | undefined): string {
    if (!pageId) return '';
    const found = this.PageList.find((p: any) => p.PageId === pageId);
    return found?.PageUrl || '';
  }

  getParentMenuTitle(parentMenuId: number | null | undefined): string {
    if (!parentMenuId) return 'Top-Level Menu';
    const found = this.MenuList.find((m: any) => m.MenuId === parentMenuId);
    return found?.MenuTitle || 'Parent Menu';
  }

  isExpanded(menuId: number): boolean {
    if (this.isSearchActive) {
      return true;
    }
    return this.expandedMenuIds[menuId] !== false;
  }

  toggleExpand(menuId: number, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.expandedMenuIds[menuId] = !this.isExpanded(menuId);
  }

  expandAll(): void {
    this.MenuList.forEach((m: any) => {
      this.expandedMenuIds[m.MenuId] = true;
    });
  }

  collapseAll(): void {
    this.MenuList.forEach((m: any) => {
      this.expandedMenuIds[m.MenuId] = false;
    });
  }

  resetForm(): void {
    this.Menu = {
      MenuId: 0,
      MenuTitle: '',
      PageId: null,
      PageName: '',
      ParentMenuId: null,
      MenuIcon: '',
      Status: 1
    };
    this.editingOriginalHasChildren = false;
    this.showIconPicker = false;
    this.isSubmitted = false;
    this.filterPage = [...this.PageList];

    if (this.formMenu) {
      this.formMenu.control.markAsPristine();
      this.formMenu.control.markAsUntouched();
    }
  }

  openCreateModal(parentMenuId: number | null = null, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.resetForm();
    this.Menu.ParentMenuId = parentMenuId;
    if (parentMenuId) {
      this.expandedMenuIds[parentMenuId] = true;
    }
    this.openModal('menuFormModal');
  }

  openEditModal(obj: any, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.resetForm();
    this.editingOriginalHasChildren = Array.isArray(obj.MenuList) && obj.MenuList.length > 0;
    this.Menu = {
      MenuId: obj.MenuId,
      MenuTitle: obj.MenuTitle || '',
      PageId: obj.PageId || null,
      PageName: obj.PageName || '',
      ParentMenuId: obj.ParentMenuId || null,
      MenuIcon: obj.MenuIcon || '',
      MenuNo: obj.MenuNo,
      Status: obj.Status ?? 1
    };
    this.filterPageList(this.Menu.PageName);
    this.openModal('menuFormModal');
  }

  onPageInputChange(value: string): void {
    this.filterPageList(value);
    const trimmed = (value || '').trim();
    if (!trimmed) {
      this.Menu.PageId = null;
      return;
    }
    const exact = this.PageList.find(
      (p: any) => (p.PageName || '').toLowerCase() === trimmed.toLowerCase()
    );
    this.Menu.PageId = exact ? exact.PageId : null;
  }

  onPageSelected(optionId: any, optionValue: string): void {
    const parsedId = Number(optionId);
    this.Menu.PageId = !isNaN(parsedId) && parsedId > 0 ? parsedId : null;
    this.Menu.PageName = optionValue;
  }

  clearSelectedPage(): void {
    this.Menu.PageId = null;
    this.Menu.PageName = '';
    this.filterPage = [...this.PageList];
  }

  selectQuickIcon(iconClass: string): void {
    this.Menu.MenuIcon = iconClass;
    this.showIconPicker = false;
  }

  filterPageList(value: any): void {
    if (value && typeof value === 'string') {
      const filterValue = value.trim().toLowerCase();
      this.filterPage = this.PageList.filter(
        (option: any) =>
          (option.PageName || '').toLowerCase().includes(filterValue) ||
          (option.PageUrl || '').toLowerCase().includes(filterValue)
      );
    } else {
      this.filterPage = [...this.PageList];
    }
  }

  getPageList(): void {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({})).toString()
    };
    this.dataLoading = true;
    this.service.getPageList(obj).subscribe(
      (r1: any) => {
        if (r1.Message == ConstantData.SuccessMessage) {
          this.PageList = r1.PageList || [];
          this.filterPage = [...this.PageList];
        } else {
          this.toastr.error(r1.Message);
        }
        this.dataLoading = false;
      },
      () => {
        this.toastr.error('Error while fetching pages');
        this.dataLoading = false;
      }
    );
  }

  getMenuList(): void {
    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({})).toString()
    };
    this.dataLoading = true;
    this.service.getMenuList(obj).subscribe(
      (r1: any) => {
        if (r1.Message == ConstantData.SuccessMessage) {
          this.MenuList = r1.MenuList || [];
          this.MenuList.forEach((m: any) => {
            if (this.expandedMenuIds[m.MenuId] === undefined) {
              this.expandedMenuIds[m.MenuId] = true;
            }
          });
        } else {
          this.toastr.error(r1.Message);
        }
        this.dataLoading = false;
      },
      () => {
        this.toastr.error('Error while fetching menu list');
        this.dataLoading = false;
      }
    );
  }

  refreshMenus(): void {
    this.getMenuList();
    this.getPageList();
  }

  saveMenu(): void {
    if (this.formMenu) {
      this.formMenu.control.markAllAsTouched();
    }
    this.isSubmitted = true;

    if (this.formMenu && this.formMenu.invalid) {
      this.toastr.error('Please fill all required fields');
      return;
    }

    const title = (this.Menu.MenuTitle || '').trim();
    if (!title) {
      this.toastr.error('Menu title is required');
      return;
    }

    // If user typed something in Page field that didn't match an existing Page
    if ((this.Menu.PageName || '').trim() && !this.Menu.PageId) {
      this.toastr.warning('Please select a Page from the dropdown suggestions or clear the Page field');
      return;
    }

    const payload: any = {
      MenuId: this.Menu.MenuId || 0,
      MenuTitle: title,
      PageId: this.Menu.PageId || null,
      ParentMenuId: this.Menu.ParentMenuId || null,
      MenuIcon: (this.Menu.MenuIcon || '').trim() || null,
      Status: this.Menu.Status ?? 1,
      UpdatedBy: this.staffLogin.StaffLoginId
    };

    const obj: RequestModel = {
      request: this.localService.encrypt(JSON.stringify(payload)).toString()
    };

    this.dataLoading = true;
    this.service.saveMenu(obj).subscribe(
      (r1: any) => {
        if (r1.Message == ConstantData.SuccessMessage) {
          this.toastr.success(
            payload.MenuId > 0 ? 'Menu updated successfully' : 'Menu created successfully'
          );
          if (payload.ParentMenuId) {
            this.expandedMenuIds[payload.ParentMenuId] = true;
          }
          this.closeModal('menuFormModal');
          this.resetForm();
          this.getMenuList();
          window.dispatchEvent(new Event('ftm_permissions_updated'));
        } else {
          this.toastr.error(r1.Message);
          this.dataLoading = false;
        }
      },
      () => {
        this.toastr.error('Error occurred while saving menu');
        this.dataLoading = false;
      }
    );
  }

  confirmDelete(menuItem: any, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    this.menuToDelete = menuItem;
    this.openModal('menuDeleteModal');
  }

  executeDeleteMenu(): void {
    if (!this.menuToDelete) return;

    const request: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ MenuId: this.menuToDelete.MenuId })).toString()
    };
    this.dataLoading = true;
    this.service.deleteMenu(request).subscribe(
      (r1: any) => {
        if (r1.Message == ConstantData.SuccessMessage) {
          this.toastr.success('Menu deleted successfully');
          this.closeModal('menuDeleteModal');
          this.menuToDelete = null;
          this.getMenuList();
          window.dispatchEvent(new Event('ftm_permissions_updated'));
        } else {
          this.toastr.error(r1.Message);
          this.dataLoading = false;
        }
      },
      () => {
        this.toastr.error('Error occurred while deleting menu');
        this.dataLoading = false;
      }
    );
  }

  menuUp(obj: any, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    const data: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ MenuId: obj.MenuId })).toString()
    };
    this.dataLoading = true;
    this.service.menuUp(data).subscribe(
      (r1: any) => {
        if (r1.Message == ConstantData.SuccessMessage) {
          this.toastr.success('Menu moved up');
          this.getMenuList();
          window.dispatchEvent(new Event('ftm_permissions_updated'));
        } else {
          this.toastr.error(r1.Message);
          this.dataLoading = false;
        }
      },
      () => {
        this.toastr.error('Error occurred while reordering menu');
        this.dataLoading = false;
      }
    );
  }

  menuDown(obj: any, event?: Event): void {
    if (event) {
      event.stopPropagation();
    }
    const data: RequestModel = {
      request: this.localService.encrypt(JSON.stringify({ MenuId: obj.MenuId })).toString()
    };
    this.dataLoading = true;
    this.service.menuDown(data).subscribe(
      (r1: any) => {
        if (r1.Message == ConstantData.SuccessMessage) {
          this.toastr.success('Menu moved down');
          this.getMenuList();
          window.dispatchEvent(new Event('ftm_permissions_updated'));
        } else {
          this.toastr.error(r1.Message);
          this.dataLoading = false;
        }
      },
      () => {
        this.toastr.error('Error occurred while reordering menu');
        this.dataLoading = false;
      }
    );
  }

  private openModal(modalId: string): void {
    const el = document.getElementById(modalId);
    if (!el) return;
    if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
      bootstrap.Modal.getOrCreateInstance(el).show();
    } else if (typeof $ !== 'undefined') {
      $('#' + modalId).modal('show');
    }
  }

  private closeModal(modalId: string): void {
    const el = document.getElementById(modalId);
    if (!el) return;
    if (typeof bootstrap !== 'undefined' && bootstrap.Modal) {
      const instance = bootstrap.Modal.getInstance(el) || bootstrap.Modal.getOrCreateInstance(el);
      instance.hide();
    } else if (typeof $ !== 'undefined') {
      $('#' + modalId).modal('hide');
    }
  }
}
