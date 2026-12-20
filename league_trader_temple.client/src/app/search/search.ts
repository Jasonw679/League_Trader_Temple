import { Component, signal, OnInit, OnDestroy } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { RiftboundCardPage, RiftboundCard } from '../app';
import { Subscription } from 'rxjs';

@Component({
  selector: 'app-search',
  standalone: false,
  templateUrl: './search.html',
  styleUrl: './search.css',
})
export class Search implements OnInit, OnDestroy {
  public readonly cards = signal<RiftboundCard[]>([]);
  public readonly isLoadingCards = signal(false);
  public readonly cardLoadError = signal('');
  readonly page = signal(1);
  readonly pages = signal(0);
  readonly total = signal(0);
  readonly search = signal('');
  private routeSub?: Subscription;
  private loadSub?: Subscription;
  constructor(private http: HttpClient, private route: ActivatedRoute) { }

  public ngOnInit(): void {
    this.routeSub = this.route.queryParamMap.subscribe(params => {
      const search = params.get('search') ?? '';
      const requestedPage = Number(params.get('page') ?? 1);
      const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1;
      this.search.set(search);
      this.page.set(page);
      this.loadCards(search, page);
    });
  }

  ngOnDestroy(): void { this.routeSub?.unsubscribe(); this.loadSub?.unsubscribe(); }

  public loadCards(search = '', pageNumber = 1): void {
    const params: Record<string, string | number> = {
      sort: 'collector_number', page: pageNumber, size: 24
    };

    if (search) {
      params['search'] = search;
    }

    this.isLoadingCards.set(true);
    this.cardLoadError.set('');

    this.loadSub?.unsubscribe();
    this.loadSub = this.http.get<RiftboundCardPage>('/riftboundcards', { params }).subscribe({
      next: (page) => {
        this.cards.set(page.items);
        this.pages.set(page.pages);
        this.total.set(page.total);
        this.isLoadingCards.set(false);
      },
      error: () => {
        this.cards.set([]);
        this.pages.set(0);
        this.total.set(0);
        this.cardLoadError.set('Unable to load Riftbound cards right now.');
        this.isLoadingCards.set(false);
      }
    });
  }
}
