import { HttpClient } from '@angular/common/http';
import { Component } from '@angular/core';
import { Router } from '@angular/router';
import { AuthService } from '../Injectable/auth-service';

@Component({
  selector: 'app-login',
  standalone: false,
  templateUrl: './login.html',
  styleUrl: './login.css',
})
export class Login {
  public username: string = '';
  public password: string = '';
  public errorMessage: string = '';
  constructor(private http: HttpClient, private router: Router, private authService: AuthService) { }

  ngOnInit() {
    const returnUrl = this.getReturnUrl();
    const googleResult = new URLSearchParams(window.location.search).get('google');
    if (googleResult === 'success') {
      this.http.get<{ id: string; username: string }>('/Account/current-user').subscribe({
        next: user => {
          this.authService.setCurrentUser(user);
          const pendingReturnUrl = sessionStorage.getItem('loginReturnUrl') ?? returnUrl;
          sessionStorage.removeItem('loginReturnUrl');
          this.router.navigateByUrl(pendingReturnUrl);
        },
        error: () => this.errorMessage = 'Google login could not be completed.'
      });
      return;
    }

    if (googleResult === 'error') {
      this.errorMessage = 'Google login could not be completed.';
    }

    if (this.authService.isLoggedIn()) {
      this.router.navigateByUrl(returnUrl);
    }
  }

  public loginWithGoogle(): void {
    sessionStorage.setItem('loginReturnUrl', this.getReturnUrl());
    window.location.href = '/Account/google-login';
  }

  public onLoginSubmit(): void {

    this.errorMessage = '';
    this.http.post<{
      exists: boolean;
      user: {
        id: string;
        username: string;
      };
    }>(`/Account/login`,
        {
          username: this.username,
          password: this.password
        }
      )
      .subscribe({
        next: (response) => {
          if (response.exists) {
            console.log('Login successful');
            this.authService.setCurrentUser(response.user);
            this.router.navigateByUrl(this.getReturnUrl());
          } else {
            alert('Invalid username or password.');
            this.router.navigate(['login']);
          }
        },
        error: (err) => {
          alert(err.error);
        },
      });
  }

  private getReturnUrl(): string {
    const returnUrl = new URLSearchParams(window.location.search).get('returnUrl');

    return returnUrl && returnUrl.startsWith('/') && !returnUrl.startsWith('//')
      ? returnUrl
      : '/';
  }
}
