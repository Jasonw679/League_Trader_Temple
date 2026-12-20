import { NgModule } from '@angular/core';
import { RouterModule, Routes } from '@angular/router';
import { Home } from './home/home';
import { CardProduct } from './card-product/card-product';
import { Search } from './search/search';
import { ShoppingCart } from './shopping-cart/shopping-cart';
import { Checkout } from './checkout/checkout';
import { OrderConfirmation } from './order-confirmation/order-confirmation';
import { Login } from './login/login';
import { CreateAnAccount } from './create-an-account/create-an-account';
import { Sell } from './account/sell/sell';
import { NotFound } from './not-found/not-found';

const routes: Routes = [
  { path: '', component: Home, pathMatch: 'full' },
  { path: 'card/:id', component: CardProduct },
  { path: 'search', component: Search },
  { path: 'shoppingcart', component: ShoppingCart },
  { path: 'checkout', component: Checkout },
  { path: 'order-confirmation', component: OrderConfirmation },
  { path: 'login', component: Login },
  { path: 'create-account', component: CreateAnAccount },
  { path: 'sell', component: Sell },
  { path: '**', component: NotFound }
];

@NgModule({
  imports: [RouterModule.forRoot(routes)],
  exports: [RouterModule]
})
export class AppRoutingModule { }
