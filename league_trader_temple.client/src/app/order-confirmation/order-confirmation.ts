import { Component, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute, Router } from '@angular/router';

interface OrderConfirmationData {
  orderId: string;
  total: number;
  createdAt: string;
  items: { productId: string; name: string; condition: string; quantity: number; price: number }[];
}

@Component({
  selector: 'app-order-confirmation',
  standalone: false,
  templateUrl: './order-confirmation.html',
  styleUrl: './order-confirmation.css'
})
export class OrderConfirmation implements OnInit {
  readonly order = signal<OrderConfirmationData | null>(null);
  readonly loading = signal(true);
  readonly error = signal('');
  readonly needsLogin = signal(false);

  constructor(private route: ActivatedRoute, private router: Router, private http: HttpClient) {}

  ngOnInit(): void {
    const id = this.route.snapshot.queryParamMap.get('id');
    if (!id) {
      this.error.set('No order reference was provided.');
      this.loading.set(false);
      return;
    }
    this.http.get<OrderConfirmationData>(`/api/checkout/orders/${encodeURIComponent(id)}`).subscribe({
      next: order => { this.order.set(order); this.loading.set(false); },
      error: err => {
        this.loading.set(false);
        this.needsLogin.set(err.status === 401 || err.status === 403);
        this.error.set(this.needsLogin() ? 'Log in to view this order.'
          : err.status === 404 ? 'Order not found.' : 'Unable to load the order right now.');
      }
    });
  }

  get returnUrl(): string { return this.router.url; }
}
