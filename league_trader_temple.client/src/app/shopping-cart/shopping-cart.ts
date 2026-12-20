import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { CartService } from '../Injectable/cart-service';
import { AuthService } from '../Injectable/auth-service';

interface StockCheck { listingId: string; available: number; price: number | null; valid: boolean; }

@Component({
  selector: 'app-shopping-cart',
  standalone: false,
  templateUrl: './shopping-cart.html',
  styleUrl: './shopping-cart.css',
})
export class ShoppingCart implements OnInit, OnDestroy {
  readonly busy = signal(false);
  readonly valid = signal(false);
  readonly message = signal('');
  readonly orderId = signal('');
  private checkVersion = 0;
  private timer?: ReturnType<typeof setInterval>;

  constructor(public cart: CartService, private http: HttpClient, public auth: AuthService, private router: Router) {}

  ngOnInit(): void {
    this.validate();
    this.timer = setInterval(() => { if (!this.busy() && this.cart.items().length) this.validate(); }, 30000);
  }

  ngOnDestroy(): void { clearInterval(this.timer); ++this.checkVersion; }

  private payload() {
    return { items: this.cart.items().map(({ listingId, quantity, price }) => ({ listingId, quantity, price })) };
  }

  validate(refresh = false): void {
    const version = ++this.checkVersion;
    this.valid.set(false);
    if (!this.cart.items().length) { this.busy.set(false); return; }
    this.busy.set(true);
    this.message.set('');
    this.http.post<StockCheck[]>('/api/checkout/validate', this.payload()).subscribe({
      next: checks => {
        if (version !== this.checkVersion) return;
        if (refresh) {
          const byId = new Map(checks.map(check => [check.listingId, check]));
          this.cart.replace(this.cart.items().flatMap(item => {
            const check = byId.get(item.listingId);
            return check && check.available > 0 && check.price !== null
              ? [{ ...item, price: check.price, available: check.available, quantity: Math.min(item.quantity, check.available) }] : [];
          }));
          this.valid.set(this.cart.items().length > 0);
          this.message.set('Cart refreshed with current prices and stock.');
        } else {
          this.valid.set(checks.every(check => check.valid));
          if (checks.some(check => !check.valid)) this.message.set('A listing changed or sold out. Refresh prices and stock before checkout.');
        }
        this.busy.set(false);
      },
      error: () => {
        if (version !== this.checkVersion) return;
        this.busy.set(false);
        this.message.set('Unable to verify stock. Please try again.');
      }
    });
  }

  checkout(): void {
    if (!this.valid() || this.busy() || !this.auth.isLoggedIn()) return;
    this.busy.set(true);
    this.message.set('');
    this.http.post<{ orderId: string }>('/api/checkout', this.payload()).subscribe({
      next: order => {
        this.valid.set(false);
        this.busy.set(false);
        this.orderId.set(order.orderId);
        this.router.navigate(['/checkout']);
      },
      error: err => {
        this.busy.set(false);
        this.valid.set(false);
        this.message.set(err.status === 409 ? 'Stock or prices changed. Refresh your cart.' : 'Checkout failed. Please verify stock and try again.');
      }
    });
  }

  remove(id: string): void { this.cart.remove(id); this.validate(); }

  get total(): number {
    return this.cart.items().reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;
  }

  changeQuantity(id: string, event: Event): void {
    const input = event.target as HTMLInputElement;
    this.cart.setQuantity(id, Number(input.value));
    input.value = String(this.cart.items().find(item => item.listingId === id)?.quantity ?? 1);
    this.validate();
  }
}
