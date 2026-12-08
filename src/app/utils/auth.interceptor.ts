import { Injectable } from '@angular/core';
import {
  HttpRequest,
  HttpHandler,
  HttpEvent,
  HttpInterceptor,
  HttpErrorResponse
} from '@angular/common/http';
import { Observable, throwError } from 'rxjs';
import { catchError } from 'rxjs/operators';
import { Router } from '@angular/router';
import { LocalService } from './local.service';
import { ToastrService } from 'ngx-toastr';

@Injectable()
export class AuthInterceptor implements HttpInterceptor {
  constructor(
    private localService: LocalService,
    private router: Router,
    private toastr: ToastrService
  ) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler): Observable<HttpEvent<unknown>> {
    const token = this.localService.getAuthToken();
    let authReq = request;
    if (token && token.trim().length > 0) {
      authReq = request.clone({
        setHeaders: {
          Authorization: `Bearer ${token}`
        }
      });
    }

    return next.handle(authReq).pipe(
      catchError((error: HttpErrorResponse) => {
        if (error.status === 401) {
          this.localService.removeAuthToken();
          this.toastr.error('Session expired or unauthorized. Please log in again.');
          // Prevent redirect loop if already on login page
          if (!this.router.url.includes('/admin-login')) {
            this.router.navigate(['/admin-login']);
          }
        } else if (error.status === 403) {
          // Treat HTTP 403 strictly as an authorization failure: do NOT clear session or redirect
          this.toastr.error('Access denied. You do not have permission to perform this action.');
        }
        return throwError(() => error);
      })
    );
  }
}
