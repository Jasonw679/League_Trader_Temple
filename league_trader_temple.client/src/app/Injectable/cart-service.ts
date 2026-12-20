import { Injectable, signal } from '@angular/core';

export interface CartItem {
  listingId: string;
  cardId: string;
  name: string;
  image: string;
  seller: string;
  condition: string;
  price: number;
  quantity: number;
  available: number;
}

@Injectable({ providedIn: 'root' })
export class CartService {
  private readonly key = 'league-trader-temple-cart';
  readonly items = signal<CartItem[]>(this.load());

  private load(): CartItem[] {
    try {
      const value: unknown = JSON.parse(localStorage.getItem(this.key) ?? '[]');
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  }

  private save(items: CartItem[]): void {
    this.items.set(items);
    try { localStorage.setItem(this.key, JSON.stringify(items)); } catch { /* Storage may be unavailable. */ }
  }

  add(item: CartItem): boolean {
    const existing = this.items().find(entry => entry.listingId === item.listingId);
    if (existing && existing.quantity >= item.available) return false;
    if (item.available < 1) return false;
    this.save(existing
      ? this.items().map(entry => entry === existing ? { ...entry, available: item.available, quantity: entry.quantity + 1 } : entry)
      : [...this.items(), { ...item, quantity: 1 }]);
    return true;
  }

  setQuantity(id: string, quantity: number): void {
    if (!Number.isInteger(quantity)) return;
    this.save(this.items().map(item => item.listingId === id
      ? { ...item, quantity: Math.max(1, Math.min(item.available, quantity)) } : item));
  }

  remove(id: string): void {
    this.save(this.items().filter(item => item.listingId !== id));
  }

  replace(items: CartItem[]): void { this.save(items); }

  clear(): void { this.save([]); }
}
