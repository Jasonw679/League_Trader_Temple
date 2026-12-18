import { HttpClient } from '@angular/common/http';
import { Component, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../Injectable/auth-service';
import { RiftboundCard, RiftboundCardPage } from '../../app';

interface AccountProductListing {
  id: string;
  productId: string;
  condition: string;
  quantity: number;
  price: number;
}

@Component({
  selector: 'app-sell',
  standalone: false,
  templateUrl: './sell.html',
  styleUrl: './sell.css',
})
export class Sell implements OnInit {
  public readonly searchTerm = signal('');
  public readonly cards = signal<RiftboundCard[]>([]);
  public readonly selectedCards = signal<RiftboundCard[]>([]);
  public readonly listedCards = signal<AccountProductListing[]>([]);
  public readonly isLoadingListings = signal(false);
  public readonly listingLoadError = signal('');
  public readonly isLoadingCards = signal(false);
  public readonly cardLoadError = signal('');

  constructor(
    private http: HttpClient,
    private router: Router,
    private auth: AuthService) { }

  public ngOnInit(): void {
    if (!this.auth.isLoggedIn()) {
      this.router.navigate(['/login'], {
        queryParams: { returnUrl: '/sell' }
      });
      return;
    }

    this.loadListedCards();
  }

  private loadListedCards(): void {
    this.isLoadingListings.set(true);
    this.listingLoadError.set('');

    this.http.get<AccountProductListing[]>('/Account/list-product').subscribe({
      next: listings => {
        this.listedCards.set(listings);
        this.isLoadingListings.set(false);
      },
      error: () => {
        this.listedCards.set([]);
        this.listingLoadError.set('Unable to load your listed cards right now.');
        this.isLoadingListings.set(false);
      }
    });
  }

  public onSearchInput(event: Event): void {
    this.searchTerm.set((event.target as HTMLInputElement).value);
  }

  public searchCards(): void {
    const search = this.searchTerm().trim();
    const params: Record<string, string | number> = {
      sort: 'collector_number'
    };

    if (search) {
      params['search'] = search;
    }

    this.isLoadingCards.set(true);
    this.cardLoadError.set('');

    this.http.get<RiftboundCardPage>('/riftboundcards', { params }).subscribe({
      next: (page) => {
        this.cards.set(page.items);
        this.isLoadingCards.set(false);
      },
      error: () => {
        this.cards.set([]);
        this.cardLoadError.set('Unable to load Riftbound cards right now.');
        this.isLoadingCards.set(false);
      }
    });
  }

  public addCard(card: RiftboundCard): void {
    this.http.post('/account/product-listing', {
      accountId: this.auth.getCurrentUser()?.id,
      productId: card.id,
      condition: 'new',
      quantity: 1,
      price: 10.00
    }).subscribe();
  }

  public removeCard(card: RiftboundCard): void {
    this.http.delete(`/account/product-listing/${encodeURIComponent(card.id)}`, {
      body: { accountId: this.auth.getCurrentUser()?.id }
    }).subscribe();
  }

  public isCardSelected(card: RiftboundCard): boolean {
    return false;
  }
}
