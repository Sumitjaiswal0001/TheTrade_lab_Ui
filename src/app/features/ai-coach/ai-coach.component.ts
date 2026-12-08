import { Component, OnInit, Input, Output, EventEmitter, ViewChild, ElementRef, AfterViewChecked } from '@angular/core';
import { AppService } from '../../utils/app.service';
import { LocalService } from '../../utils/local.service';
import { RequestModel } from '../../utils/interface';

interface ChatMessage {
  id: string;
  sender: 'user' | 'assistant';
  text?: string;
  response?: {
    Query: string;
    DirectAnswer: string;
    QuantitativeSupportingData: string;
    IdentifiedBehavioralLeak: string;
    CorrectiveRecommendations: string[];
    KeyMetrics?: {
      TotalTradesAnalyzed: number;
      OverallWinRate: number;
      TotalNetProfit: number;
      ProfitFactor: number;
      AverageRMultiple: number;
      PrimaryMistakePattern: string;
      SessionBreakdown: Array<{
        SessionName: string;
        TotalTrades: number;
        WinRate: number;
        NetProfit: number;
        ProfitFactor: number;
        AverageRMultiple: number;
      }>;
      SymbolBreakdown: Array<{
        Symbol: string;
        TotalTrades: number;
        WinRate: number;
        NetProfit: number;
      }>;
    };
    RawMarkdown?: string;
    EngineProvider?: string;
  };
  timestamp: Date;
}

@Component({
  selector: 'app-ai-coach',
  templateUrl: './ai-coach.component.html',
  styleUrls: ['./ai-coach.component.css']
})
export class AiCoachComponent implements OnInit, AfterViewChecked {
  @Input() isOpen: boolean = false;
  @Output() closed = new EventEmitter<void>();

  @ViewChild('scrollContainer') private scrollContainer!: ElementRef;

  tradingAccounts: any[] = [];
  selectedAccountId: number = 0;
  selectedSymbol: string = '';
  selectedTimeframe: string = '';

  isMinimized: boolean = false;
  inputQuery: string = '';
  isLoading: boolean = false;
  messages: ChatMessage[] = [];

  quickPrompts: string[] = [
    'Why am I losing money on XAUUSD during the London session?',
    'What is my primary behavioral mistake across recent trades?',
    'Compare my win rate and net profit between London and NYAM.',
    'Which setup model yields the highest average R-multiple?',
    'Run a risk sentinel audit and give me 3 corrective execution rules.',
    'Should I avoid trading on Fridays or after consecutive losses?'
  ];

  private readonly CHAT_STORAGE_KEY = 'mytradelab_ai_sentinel_chat';
  private shouldScrollBottom = false;

  constructor(
    private appService: AppService,
    private localService: LocalService
  ) {}

  ngOnInit(): void {
    this.loadTradingAccounts();
    this.loadChatHistory();
  }

  loadChatHistory(): void {
    try {
      const saved = localStorage.getItem(this.CHAT_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          this.messages = parsed.map((m: any) => ({
            ...m,
            timestamp: m.timestamp ? new Date(m.timestamp) : new Date()
          }));
          this.shouldScrollBottom = true;
          return;
        }
      }
    } catch (e) {
      console.warn('Failed to load chat history from localStorage', e);
    }
    this.initWelcomeMessage();
  }

  saveChatHistory(): void {
    try {
      // Retain the latest 50 messages to ensure localStorage safety
      const historyToSave = this.messages.slice(-50);
      localStorage.setItem(this.CHAT_STORAGE_KEY, JSON.stringify(historyToSave));
    } catch (e) {
      console.warn('Failed to save chat history to localStorage', e);
    }
  }

  ngAfterViewChecked(): void {
    if (this.shouldScrollBottom) {
      this.scrollToBottom();
      this.shouldScrollBottom = false;
    }
  }

  private scrollToBottom(): void {
    try {
      if (this.scrollContainer) {
        this.scrollContainer.nativeElement.scrollTop = this.scrollContainer.nativeElement.scrollHeight;
      }
    } catch (err) {}
  }

  private buildRequest(data: any = {}): RequestModel {
    return {
      request: this.localService.encrypt(JSON.stringify(data)).toString()
    };
  }

  loadTradingAccounts(): void {
    this.appService.getTradingAccountList(this.buildRequest({ Status: 1 })).subscribe({
      next: (res: any) => {
        if (res && res.TradingAccountList) {
          this.tradingAccounts = res.TradingAccountList;
        } else if (res && res.data) {
          this.tradingAccounts = res.data;
        }
      },
      error: (err: any) => console.error('Error fetching accounts for AI Coach', err)
    });
  }

  initWelcomeMessage(): void {
    this.messages = [
      {
        id: 'welcome',
        sender: 'assistant',
        text: 'Greetings. I am your Institutional AI Performance Coach and Behavioral Risk Sentinel. Ask any natural language question about your trading journal executions, session win rates, drawdown patterns, or recurring behavioral leaks.',
        timestamp: new Date()
      }
    ];
  }

  close(): void {
    this.isOpen = false;
    this.isMinimized = false;
    this.closed.emit();
  }

  toggleMinimize(): void {
    this.isMinimized = !this.isMinimized;
    if (!this.isMinimized) {
      this.shouldScrollBottom = true;
    }
  }

  selectQuickPrompt(promptText: string): void {
    this.inputQuery = promptText;
    this.sendQuery();
  }

  sendQuery(): void {
    const q = this.inputQuery.trim();
    if (!q || this.isLoading) return;

    // Prepare prior conversation context BEFORE appending the current user query (prevents duplicate trailing turn)
    const conversationHistory = this.messages
      .filter(m => m.id !== 'welcome' && (m.text || m.response))
      .slice(-6)
      .map(m => ({
        Role: m.sender === 'user' ? 'user' : 'assistant',
        Content: m.sender === 'user' ? (m.text || '') : (m.response?.DirectAnswer || m.text || '')
      }));

    // Add user message
    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: 'user',
      text: q,
      timestamp: new Date()
    };
    this.messages.push(userMsg);
    this.saveChatHistory();
    this.inputQuery = '';
    this.isLoading = true;
    this.shouldScrollBottom = true;

    this.appService.queryAiJournal(q, this.selectedAccountId || undefined, conversationHistory, {
      symbol: this.selectedSymbol || undefined,
      timeframe: this.selectedTimeframe || undefined
    }).subscribe({
      next: (res: any) => {
        this.isLoading = false;
        if (res && res.Success && res.Data) {
          const aiMsg: ChatMessage = {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            response: res.Data,
            timestamp: new Date()
          };
          this.messages.push(aiMsg);
        } else {
          this.messages.push({
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            text: res?.Message || 'Journal query returned an unexpected response format.',
            timestamp: new Date()
          });
        }
        this.saveChatHistory();
        this.shouldScrollBottom = true;
      },
      error: (err: any) => {
        this.isLoading = false;
        const errMsg = err?.error?.Message || err?.message || 'Failed to complete AI journal query. Check backend connectivity.';
        this.messages.push({
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: 'Error: ' + errMsg,
          timestamp: new Date()
        });
        this.saveChatHistory();
        this.shouldScrollBottom = true;
      }
    });
  }

  clearChat(): void {
    try {
      localStorage.removeItem(this.CHAT_STORAGE_KEY);
    } catch (e) {}
    this.initWelcomeMessage();
  }
}
