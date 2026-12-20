import { Component, OnDestroy, OnInit, signal } from '@angular/core';
import { ActivatedRoute } from '@angular/router';
import { HttpClient } from '@angular/common/http';
import { Subscription } from 'rxjs';
import { RiftboundCard, RiftboundCardPage } from '../app';
import { CartService } from '../Injectable/cart-service';

interface ProductListing {
  id: string;
  condition: string;
  quantity: number;
  price: number;
  seller: string;
}

@Component({
  selector: 'app-card-product',
  standalone: false,
  templateUrl: './card-product.html',
  styleUrls: ['./card-product.css'],
})
export class CardProduct implements OnInit, OnDestroy {
  private static readonly visitorStorageKey = 'league-trader-temple-user-id';

  productId: string | null = null;
  public readonly product = signal<RiftboundCard | null>(null);
  public readonly loading = signal<boolean>(false);
  public readonly listings = signal<ProductListing[]>([]);
  public readonly listingsLoading = signal<boolean>(false);
  public readonly listingsError = signal<string | null>(null);
  public readonly cartMessage = signal('');
  error: string | null = null;

  private routeSub?: Subscription;
  private fetchSub?: Subscription;
  private listingsSub?: Subscription;
  private visitSub?: Subscription;

  constructor(private route: ActivatedRoute, private http: HttpClient, public cart: CartService) {}

  public addToCart(listing: ProductListing): void {
    const card = this.product();
    if (!card) return;
    const added = this.cart.add({
      listingId: listing.id, cardId: card.id, name: card.name, image: card.image,
      seller: listing.seller, condition: listing.condition, price: listing.price,
      quantity: 1, available: listing.quantity
    });
    this.cartMessage.set(added ? 'Added to cart.' : 'All available copies are already in your cart.');
  }

  ngOnInit(): void {
    this.routeSub = this.route.paramMap.subscribe((params) => {
      this.productId = params.get('id');
      this.error = null;
      this.product.set(null);
      this.listings.set([]);
      this.listingsLoading.set(false);
      this.listingsError.set(null);
      this.cartMessage.set('');
      this.listingsSub?.unsubscribe();

      if (this.productId) {
        this.loadProductById(this.productId);
      }
    });
  }

  private loadProductById(id: string): void {
    this.loading.set(true);
    this.fetchSub?.unsubscribe();
    const params = { id };
    this.fetchSub = this.http.get<RiftboundCardPage>('/riftboundcards', { params })
      .subscribe({
        next: (page) => {
          const product = page.items.length > 0 ? page.items[0] : null;
          this.product.set(product);
          this.error = product ? null : 'Card not found';
          if (product) {
            this.recordVisit(product.id);
            this.loadListings(product.id);
          }
          this.loading.set(false);
        },
        error: (err) => {
          this.error = err?.message || 'Failed to load product';
          this.loading.set(false);
        }
      });
  }

  private loadListings(productId: string): void {
    this.listingsLoading.set(true);
    this.listingsError.set(null);
    this.listingsSub?.unsubscribe();
    this.listingsSub = this.http.get<ProductListing[]>(
      `/Account/product-listing/${encodeURIComponent(productId)}`
    ).subscribe({
      next: (listings) => {
        this.listings.set(listings);
        this.listingsLoading.set(false);
      },
      error: () => {
        this.listings.set([]);
        this.listingsError.set('Unable to load listings for this card right now.');
        this.listingsLoading.set(false);
      }
    });
  }

  private recordVisit(cardId: string): void {
    const userId = this.getOrCreateVisitorId();

    this.visitSub?.unsubscribe();
    this.visitSub = this.http.post<void>(
      `/riftboundcards/${encodeURIComponent(cardId)}/visits`,
      { userId }
    ).subscribe({
      error: () => {
        // Visit tracking should not block card browsing.
      }
    });
  }

  private getOrCreateVisitorId(): string {
    const existingUserId = localStorage.getItem(CardProduct.visitorStorageKey);

    if (existingUserId) {
      return existingUserId;
    }

    const userId = crypto.randomUUID();
    localStorage.setItem(CardProduct.visitorStorageKey, userId);
    return userId;
  }

  ngOnDestroy(): void {
    this.routeSub?.unsubscribe();
    this.fetchSub?.unsubscribe();
    this.listingsSub?.unsubscribe();
    this.visitSub?.unsubscribe();
  }
}
