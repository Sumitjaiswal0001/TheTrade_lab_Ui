import { Component, EventEmitter, HostListener, Input, Output } from '@angular/core';

@Component({
  selector: 'app-image-lightbox',
  templateUrl: './image-lightbox.component.html',
  styleUrls: ['./image-lightbox.component.css']
})
export class ImageLightboxComponent {
  @Input() isOpen: boolean = false;
  @Input() images: string[] = [];
  @Input() currentIndex: number = 0;
  @Input() title: string = '';

  @Output() close = new EventEmitter<void>();

  public isZoomed: boolean = false;

  get currentImageUrl(): string {
    if (this.images && this.images.length > 0 && this.currentIndex >= 0 && this.currentIndex < this.images.length) {
      return this.images[this.currentIndex];
    }
    return '';
  }

  @HostListener('document:keydown', ['$event'])
  handleKeyboardEvent(event: KeyboardEvent): void {
    if (!this.isOpen) return;
    if (event.key === 'Escape') {
      this.closeLightbox();
    } else if (event.key === 'ArrowRight') {
      this.next();
    } else if (event.key === 'ArrowLeft') {
      this.prev();
    }
  }

  public closeLightbox(): void {
    this.isZoomed = false;
    this.close.emit();
  }

  public prev(): void {
    if (this.images.length <= 1) return;
    this.currentIndex = (this.currentIndex - 1 + this.images.length) % this.images.length;
    this.isZoomed = false;
  }

  public next(): void {
    if (this.images.length <= 1) return;
    this.currentIndex = (this.currentIndex + 1) % this.images.length;
    this.isZoomed = false;
  }

  public toggleZoom(e: MouseEvent): void {
    e.stopPropagation();
    this.isZoomed = !this.isZoomed;
  }
}
