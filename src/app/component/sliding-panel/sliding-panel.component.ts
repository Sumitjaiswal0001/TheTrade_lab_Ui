import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';

@Component({
  selector: 'app-sliding-panel',
  templateUrl: './sliding-panel.component.html',
  styleUrls: ['./sliding-panel.component.css']
})
export class SlidingPanelComponent {
  @Input() isOpen: boolean = false;
  @Input() title: string = '';
  @Input() subtitle: string = '';
  @Input() icon: string = 'bi-sliders';
  @Input() width: '520px' | '1000px' | string = '520px';
  @Input() isSubmitting: boolean = false;
  @Input() saveButtonText: string = 'Save Changes';
  @Input() showFooter: boolean = true;
  @Input() isValid: boolean = true;

  @Output() close = new EventEmitter<void>();
  @Output() closed = new EventEmitter<void>();
  @Output() save = new EventEmitter<void>();

  @HostListener('document:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    if (!this.isOpen) return;
    if (event.key === 'Escape') {
      this.closePanel();
    }
  }

  public closePanel(): void {
    this.close.emit();
    this.closed.emit();
  }

  public onSave(): void {
    this.save.emit();
  }
}
