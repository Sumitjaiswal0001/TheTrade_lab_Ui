import { Component, Input, OnChanges, OnInit, SimpleChanges } from '@angular/core';

export interface CalendarDay {
  date: Date;
  dayNumber: number;
  isCurrentMonth: boolean;
  isToday: boolean;
  isWeekend: boolean;
  hasTrades: boolean;
  tradeCount: number;
  dailyPnL: number;
  winCount: number;
  lossCount: number;
  winRate: number;
  colorIntensity: string;
  trades: any[];
}

export interface MonthlyStats {
  totalPnL: number;
  totalTrades: number;
  winningTrades: number;
  losingTrades: number;
  winRatePct: number;
  winningDays: number;
  losingDays: number;
  breakEvenDays: number;
  bestDayPnL: number;
  worstDayPnL: number;
  profitFactor: number;
}

@Component({
  selector: 'app-pnl-calendar-heatmap',
  templateUrl: './pnl-calendar-heatmap.component.html',
  styleUrls: ['./pnl-calendar-heatmap.component.scss']
})
export class PnlCalendarHeatmapComponent implements OnInit, OnChanges {
  @Input() trades: any[] = [];

  public currentYear: number = new Date().getFullYear();
  public currentMonth: number = new Date().getMonth(); // 0 - 11
  public calendarDays: CalendarDay[] = [];
  public selectedDay: CalendarDay | null = null;
  public showDayModal: boolean = false;

  public weekDays: string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

  public stats: MonthlyStats = {
    totalPnL: 0,
    totalTrades: 0,
    winningTrades: 0,
    losingTrades: 0,
    winRatePct: 0,
    winningDays: 0,
    losingDays: 0,
    breakEvenDays: 0,
    bestDayPnL: 0,
    worstDayPnL: 0,
    profitFactor: 0
  };

  public monthNames: string[] = [
    'January', 'February', 'March', 'April', 'May', 'June',
    'July', 'August', 'September', 'October', 'November', 'December'
  ];

  ngOnInit(): void {
    this.rebuildCalendar();
  }

  ngOnChanges(changes: SimpleChanges): void {
    if (changes['trades']) {
      this.rebuildCalendar();
    }
  }

  public get currentMonthLabel(): string {
    return `${this.monthNames[this.currentMonth]} ${this.currentYear}`;
  }

  public previousMonth(): void {
    if (this.currentMonth === 0) {
      this.currentMonth = 11;
      this.currentYear--;
    } else {
      this.currentMonth--;
    }
    this.rebuildCalendar();
  }

  public nextMonth(): void {
    if (this.currentMonth === 11) {
      this.currentMonth = 0;
      this.currentYear++;
    } else {
      this.currentMonth++;
    }
    this.rebuildCalendar();
  }

  public goToToday(): void {
    const now = new Date();
    this.currentYear = now.getFullYear();
    this.currentMonth = now.getMonth();
    this.rebuildCalendar();
  }

  public onSelectDay(day: CalendarDay): void {
    if (!day.hasTrades) return;
    this.selectedDay = day;
    this.showDayModal = true;
  }

  public closeDayModal(): void {
    this.showDayModal = false;
    this.selectedDay = null;
  }

  public rebuildCalendar(): void {
    const today = new Date();
    const firstDayOfMonth = new Date(this.currentYear, this.currentMonth, 1);
    const lastDayOfMonth = new Date(this.currentYear, this.currentMonth + 1, 0);

    // Filter trades in this month
    const tradesInMonth = (this.trades || []).filter(t => {
      const dt = this.parseTradeDate(t.closeTime || t.openTime || t.CloseTime || t.OpenTime || t.date || t.Date);
      return dt && dt.getFullYear() === this.currentYear && dt.getMonth() === this.currentMonth;
    });

    this.calculateMonthlyStats(tradesInMonth);

    // Build day map: YYYY-MM-DD -> trades array
    const dayTradeMap = new Map<string, any[]>();
    for (const t of (this.trades || [])) {
      const dt = this.parseTradeDate(t.closeTime || t.openTime || t.CloseTime || t.OpenTime || t.date || t.Date);
      if (dt) {
        const key = this.getDateKey(dt);
        if (!dayTradeMap.has(key)) {
          dayTradeMap.set(key, []);
        }
        dayTradeMap.get(key)!.push(t);
      }
    }

    // Determine start day of week (0=Sun, 1=Mon, ..., 6=Sat)
    // We want Monday = 0, Sunday = 6
    let startDayOfWeek = firstDayOfMonth.getDay() - 1;
    if (startDayOfWeek === -1) startDayOfWeek = 6; // Sunday is 6

    const days: CalendarDay[] = [];

    // Prepend leading days from previous month
    const prevMonthLastDay = new Date(this.currentYear, this.currentMonth, 0).getDate();
    for (let i = startDayOfWeek - 1; i >= 0; i--) {
      const dNum = prevMonthLastDay - i;
      const d = new Date(this.currentYear, this.currentMonth - 1, dNum);
      days.push(this.createCalendarDay(d, false, today, dayTradeMap));
    }

    // Current month days
    for (let i = 1; i <= lastDayOfMonth.getDate(); i++) {
      const d = new Date(this.currentYear, this.currentMonth, i);
      days.push(this.createCalendarDay(d, true, today, dayTradeMap));
    }

    // Trailing days to fill 35 or 42 grid cells
    const remaining = (7 - (days.length % 7)) % 7;
    for (let i = 1; i <= remaining; i++) {
      const d = new Date(this.currentYear, this.currentMonth + 1, i);
      days.push(this.createCalendarDay(d, false, today, dayTradeMap));
    }

    this.calendarDays = days;
  }

  private createCalendarDay(
    date: Date,
    isCurrentMonth: boolean,
    today: Date,
    dayMap: Map<string, any[]>
  ): CalendarDay {
    const key = this.getDateKey(date);
    const dayTrades = dayMap.get(key) || [];
    const isToday = date.getFullYear() === today.getFullYear() &&
                    date.getMonth() === today.getMonth() &&
                    date.getDate() === today.getDate();
    const dayOfWeek = date.getDay();
    const isWeekend = dayOfWeek === 0 || dayOfWeek === 6;

    let dailyPnL = 0;
    let winCount = 0;
    let lossCount = 0;

    for (const t of dayTrades) {
      const pnl = Number(t.netProfit !== undefined ? t.netProfit : (t.NetProfit !== undefined ? t.NetProfit : 0));
      dailyPnL += pnl;
      if (pnl > 0) winCount++;
      else if (pnl < 0) lossCount++;
    }

    const tradeCount = dayTrades.length;
    const roundedDailyPnL = Math.round(dailyPnL * 100) / 100;
    const winRate = tradeCount > 0 ? Math.round((winCount / tradeCount) * 100) : 0;

    // Color intensity styling based on rounded realized daily P&L
    let colorIntensity = 'transparent';
    if (dayTrades.length > 0) {
      if (roundedDailyPnL > 0) {
        const alpha = Math.min(0.85, 0.25 + Math.min(1, roundedDailyPnL / 1000) * 0.6);
        colorIntensity = `rgba(0, 214, 163, ${alpha})`;
      } else if (roundedDailyPnL < 0) {
        const alpha = Math.min(0.85, 0.25 + Math.min(1, Math.abs(roundedDailyPnL) / 1000) * 0.6);
        colorIntensity = `rgba(255, 93, 115, ${alpha})`;
      } else {
        colorIntensity = 'rgba(148, 163, 184, 0.2)';
      }
    }

    return {
      date,
      dayNumber: date.getDate(),
      isCurrentMonth,
      isToday,
      isWeekend,
      hasTrades: tradeCount > 0,
      tradeCount,
      dailyPnL: roundedDailyPnL,
      winCount,
      lossCount,
      winRate,
      colorIntensity,
      trades: dayTrades
    };
  }

  private calculateMonthlyStats(monthlyTrades: any[]): void {
    let totalPnL = 0;
    let grossWins = 0;
    let grossLosses = 0;
    let winTrades = 0;
    let lossTrades = 0;

    const dayTotals = new Map<string, number>();

    for (const t of monthlyTrades) {
      const pnl = Number(t.netProfit !== undefined ? t.netProfit : (t.NetProfit !== undefined ? t.NetProfit : 0));
      totalPnL += pnl;
      if (pnl > 0) {
        grossWins += pnl;
        winTrades++;
      } else if (pnl < 0) {
        grossLosses += Math.abs(pnl);
        lossTrades++;
      }

      const dt = this.parseTradeDate(t.closeTime || t.openTime || t.CloseTime || t.OpenTime || t.date || t.Date);
      if (dt) {
        const key = this.getDateKey(dt);
        dayTotals.set(key, (dayTotals.get(key) || 0) + pnl);
      }
    }

    let winDays = 0;
    let lossDays = 0;
    let beDays = 0;
    let bestDay = 0;
    let worstDay = 0;

    dayTotals.forEach((val) => {
      if (val > 0) winDays++;
      else if (val < 0) lossDays++;
      else beDays++;

      if (val > bestDay) bestDay = val;
      if (val < worstDay) worstDay = val;
    });

    const totalT = monthlyTrades.length;
    const wr = totalT > 0 ? Math.round((winTrades / totalT) * 100) : 0;
    const pf = grossLosses > 0 ? Math.round((grossWins / grossLosses) * 100) / 100 : (grossWins > 0 ? 999 : 0);

    this.stats = {
      totalPnL: Math.round(totalPnL * 100) / 100,
      totalTrades: totalT,
      winningTrades: winTrades,
      losingTrades: lossTrades,
      winRatePct: wr,
      winningDays: winDays,
      losingDays: lossDays,
      breakEvenDays: beDays,
      bestDayPnL: Math.round(bestDay * 100) / 100,
      worstDayPnL: Math.round(worstDay * 100) / 100,
      profitFactor: pf
    };
  }

  private getDateKey(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  private parseTradeDate(val: any): Date | null {
    if (!val) return null;
    if (val instanceof Date) return isNaN(val.getTime()) ? null : val;
    if (typeof val === 'string') {
      // Handle ASP.NET JSON dates /Date(1234567890)/
      if (val.indexOf('/Date(') !== -1) {
        const match = /\/Date\((\d+)\)\//.exec(val);
        if (match) return new Date(parseInt(match[1], 10));
      }
      // Handle "yyyy-MM-dd HH:mm:ss" or "yyyy-MM-ddTHH:mm:ss"
      const isoCandidate = val.trim().replace(' ', 'T');
      const d = new Date(isoCandidate);
      if (!isNaN(d.getTime())) return d;
    }
    const d2 = new Date(val);
    return isNaN(d2.getTime()) ? null : d2;
  }
}
