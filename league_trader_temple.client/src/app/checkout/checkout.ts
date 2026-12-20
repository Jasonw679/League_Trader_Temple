import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { CartService } from '../Injectable/cart-service';
import { AuthService } from '../Injectable/auth-service';

@Component({
  selector: 'app-checkout',
  standalone: false,
  templateUrl: './checkout.html',
  styleUrl: './checkout.css'
})
export class Checkout implements OnInit {
  readonly busy = signal(false);
  readonly valid = signal(false);
  readonly error = signal('');
  readonly orderId = signal('');

  constructor(public cart: CartService, public auth: AuthService, private http: HttpClient, private router: Router) {}

  ngOnInit(): void {
    this.validate();
  }

  get total(): number {
    return this.cart.items().reduce((sum, item) => sum + Math.round(item.price * 100) * item.quantity, 0) / 100;
  }

  private payload() {
    return { items: this.cart.items().map(({ listingId, quantity, price }) => ({ listingId, quantity, price })) };
  }

  validate(): void {
    if (!this.cart.items().length) return;
    this.busy.set(true);
    this.valid.set(false);
    this.error.set('');
    this.http.post<{ valid: boolean }[]>('/api/checkout/validate', this.payload()).subscribe({
      next: checks => {
        this.valid.set(checks.length === this.cart.items().length && checks.every(check => check.valid));
        if (!this.valid()) this.error.set('A listing changed or sold out. Return to your cart to refresh it.');
        this.busy.set(false);
      },
      error: () => { this.busy.set(false); this.error.set('Unable to verify stock. Please try again.'); }
    });
  }

  placeOrder(): void {
    if (!this.valid() || this.busy() || this.orderId()) return;
    if (!this.auth.isLoggedIn()) {
      void this.router.navigate(['/login'], { queryParams: { returnUrl: '/checkout' } });
      return;
    }
    this.busy.set(true);
    this.error.set('');
    this.http.post<{ orderId: string }>('/api/checkout', this.payload()).subscribe({
      next: order => {
        this.cart.clear();
        this.busy.set(false);
        this.valid.set(false);
        void this.router.navigate(['/order-confirmation'], { queryParams: { id: order.orderId }, replaceUrl: true });
      },
      error: err => {
        this.busy.set(false);
        this.valid.set(false);
        this.error.set(err.status === 401 || err.status === 403 ? 'Please log in again before placing your order.'
          : err.status === 409 ? 'Stock or prices changed. Refresh your cart.'
          : 'Order could not be confirmed. Please check before retrying.');
      }
    });
  }
}
