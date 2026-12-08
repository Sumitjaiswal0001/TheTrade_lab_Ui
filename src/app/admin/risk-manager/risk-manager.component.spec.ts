import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { RouterTestingModule } from '@angular/router/testing';
import { ToastrModule, ToastrService } from 'ngx-toastr';
import { FormsModule } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { RiskManagerComponent } from './risk-manager.component';

describe('RiskManagerComponent', () => {
  let component: RiskManagerComponent;
  let fixture: ComponentFixture<RiskManagerComponent>;

  beforeEach(async () => {
    (window as any).$ = () => ({ modal: () => {} });

    await TestBed.configureTestingModule({
      imports: [
        HttpClientTestingModule,
        RouterTestingModule,
        ToastrModule.forRoot(),
        FormsModule
      ],
      declarations: [ RiskManagerComponent ],
      providers: [ ToastrService ],
      schemas: [ NO_ERRORS_SCHEMA ]
    })
    .compileComponents();

    fixture = TestBed.createComponent(RiskManagerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('should create the RiskManagerComponent', () => {
    expect(component).toBeTruthy();
  });

  it('should reset risk rule form to standard funded account rules (5% daily, 10% overall)', () => {
    component.resetForm();
    expect(component.AccountRule.MaxDailyLossPercent).toBe(5.0);
    expect(component.AccountRule.MaxOverallDrawdownPercent).toBe(10.0);
    expect(component.AccountRule.ProfitTargetPercent).toBe(10.0);
    expect(component.isSubmitted).toBeFalse();
  });
});
