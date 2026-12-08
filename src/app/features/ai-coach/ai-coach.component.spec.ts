import { ComponentFixture, TestBed } from '@angular/core/testing';
import { FormsModule } from '@angular/forms';
import { of } from 'rxjs';
import { AiCoachComponent } from './ai-coach.component';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';

describe('AiCoachComponent', () => {
  let component: AiCoachComponent;
  let fixture: ComponentFixture<AiCoachComponent>;

  const mockAppService = {
    getTradingAccountList: jasmine.createSpy('getTradingAccountList').and.returnValue(of({ TradingAccountList: [] })),
    queryAiJournal: jasmine.createSpy('queryAiJournal').and.returnValue(of({
      Success: true,
      Data: {
        Query: 'How is XAUUSD performing?',
        DirectAnswer: 'XAUUSD is +$400 in London.',
        QuantitativeSupportingData: 'Win Rate: 100%',
        IdentifiedBehavioralLeak: '',
        CorrectiveRecommendations: []
      }
    }))
  };

  beforeEach(async () => {
    mockAppService.queryAiJournal.calls.reset();

    await TestBed.configureTestingModule({
      declarations: [AiCoachComponent],
      imports: [FormsModule],
      providers: [
        { provide: AppService, useValue: mockAppService },
        { provide: LocalService, useValue: { encrypt: (v: string) => v } }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(AiCoachComponent);
    component = fixture.componentInstance;
    component.clearChat();
    fixture.detectChanges();
  });

  it('should send selected symbol, timeframe, and prior history without duplicating current query', () => {
    component.selectedAccountId = 5;
    component.selectedSymbol = 'XAUUSD';
    component.selectedTimeframe = 'M15';
    component.inputQuery = 'How is XAUUSD performing?';

    component.sendQuery();

    expect(mockAppService.queryAiJournal).toHaveBeenCalledWith(
      'How is XAUUSD performing?',
      5,
      [],
      { symbol: 'XAUUSD', timeframe: 'M15' }
    );
  });
});
