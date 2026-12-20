import { HttpClient } from '@angular/common/http';
import { Component, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../../Injectable/auth-service';
import { RiftboundCard, RiftboundCardPage } from '../../app';

interface AccountProductListing {
  id: string;
  productId: string;
  productName: string;
  condition: string;
  quantity: number;
  price: number;
}

interface ListingDraft {
  card: RiftboundCard;
  price: number | null;
  condition: number;
  quantity: number | null;
  saving: boolean;
  error: string;
}

interface ListingEdit {
  listing: AccountProductListing;
  price: number | null;
  condition: number;
  quantity: number | null;
  saving: boolean;
  error: string;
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
  public readonly selectedCards = signal<ListingDraft[]>([]);
  public readonly conditions = [
    { value: 0, label: 'Near Mint' },
    { value: 1, label: 'Lightly Played' },
    { value: 2, label: 'Moderately Played' },
    { value: 3, label: 'Heavily Played' },
    { value: 4, label: 'Damaged' }
  ];
  public readonly listedCards = signal<AccountProductListing[]>([]);
  public readonly editing = signal<ListingEdit | null>(null);
  public readonly removeConfirmation = signal<string | null>(null);
  public readonly removing = signal(false);
  public readonly listingActionError = signal('');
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
    if (this.isCardSelected(card)) return;
    this.selectedCards.update(drafts => [...drafts, {
      card, price: null, condition: 0, quantity: 1, saving: false, error: ''
    }]);
  }

  public removeCard(draft: ListingDraft): void {
    this.selectedCards.update(drafts => drafts.filter(item => item !== draft));
  }

  public saveListing(draft: ListingDraft): void {
    const accountId = this.auth.getCurrentUser()?.id;
    if (!accountId || draft.saving || draft.price === null || !Number.isFinite(draft.price) ||
        draft.price <= 0 || draft.quantity === null || !Number.isInteger(draft.quantity) || draft.quantity < 1) {
      return;
    }

    draft.saving = true;
    draft.error = '';
    this.http.post('/Account/list-product', {
      accountId,
      productId: draft.card.id,
      condition: draft.condition,
      quantity: draft.quantity,
      price: draft.price
    }).subscribe({
      next: () => {
        this.removeCard(draft);
        this.loadListedCards();
      },
      error: err => {
        draft.saving = false;
        draft.error = err.status === 409
          ? 'This card is already listed in that condition.'
          : 'Unable to save this listing. Please try again.';
      }
    });
  }

  public isCardSelected(card: RiftboundCard): boolean {
    return this.selectedCards().some(draft => draft.card.id === card.id);
  }

  public conditionLabel(condition: string): string {
    return this.conditions.find(item => item.label.replace(/\s/g, '') === condition)?.label ?? condition;
  }

  public editListing(listing: AccountProductListing): void {
    const condition = this.conditions.find(item => item.label.replace(/\s/g, '') === listing.condition);
    this.listingActionError.set('');
    this.removeConfirmation.set(null);
    this.editing.set({
      listing, price: listing.price, condition: condition?.value ?? 0,
      quantity: listing.quantity, saving: false, error: ''
    });
  }

  public saveEdit(edit: ListingEdit): void {
    const accountId = this.auth.getCurrentUser()?.id;
    if (!accountId || edit.saving || edit.price === null || !Number.isFinite(edit.price) ||
        edit.price <= 0 || edit.quantity === null || !Number.isInteger(edit.quantity) || edit.quantity < 1) return;

    edit.saving = true;
    edit.error = '';
    this.http.put(`/Account/list-product/${encodeURIComponent(edit.listing.id)}`, {
      accountId, productId: edit.listing.productId,
      price: edit.price, condition: edit.condition, quantity: edit.quantity
    }).subscribe({
      next: () => {
        this.editing.set(null);
        this.loadListedCards();
      },
      error: err => {
        edit.saving = false;
        edit.error = err.status === 409
          ? 'This card is already listed in that condition.'
          : 'Unable to update this listing. Please try again.';
      }
    });
  }

  public confirmRemoval(id: string): void {
    this.editing.set(null);
    this.listingActionError.set('');
    this.removeConfirmation.set(id);
  }

  public removeListing(id: string): void {
    if (this.removing()) return;
    this.removing.set(true);
    this.listingActionError.set('');
    this.http.delete(`/Account/list-product/${encodeURIComponent(id)}`).subscribe({
      next: () => {
        this.removing.set(false);
        this.removeConfirmation.set(null);
        this.loadListedCards();
      },
      error: () => {
        this.removing.set(false);
        this.listingActionError.set('Unable to remove this listing. Please try again.');
      }
    });
  }
}
