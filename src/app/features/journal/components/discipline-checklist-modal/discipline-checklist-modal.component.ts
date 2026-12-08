import { Component, EventEmitter, Input, Output, OnInit } from '@angular/core';
import { ChecklistItem, JournalAnalyticsService } from '../../services/journal-analytics.service';

@Component({
  selector: 'app-discipline-checklist-modal',
  templateUrl: './discipline-checklist-modal.component.html',
  styleUrls: ['./discipline-checklist-modal.component.scss']
})
export class DisciplineChecklistModalComponent implements OnInit {
  @Input() checklist: ChecklistItem[] = [];
  @Output() completed = new EventEmitter<boolean>();
  @Output() close = new EventEmitter<void>();

  public isAllRequiredChecked: boolean = false;

  constructor(private analyticsService: JournalAnalyticsService) {}

  ngOnInit(): void {
    if (!this.checklist || this.checklist.length === 0) {
      this.checklist = this.analyticsService.getDefaultChecklist();
    }
    this.checkAdherence();
  }

  public onItemToggle(): void {
    this.checkAdherence();
  }

  private checkAdherence(): void {
    const requiredItems = this.checklist.filter(i => i.required);
    this.isAllRequiredChecked = requiredItems.every(i => i.checked);
  }

  public confirmAdherence(): void {
    if (!this.isAllRequiredChecked) return;
    this.completed.emit(true);
    this.close.emit();
  }

  public onClose(): void {
    this.close.emit();
  }
}
