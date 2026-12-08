import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { HTTP_INTERCEPTORS, HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { ToastrService } from 'ngx-toastr';
import { AuthInterceptor } from './auth.interceptor';
import { LocalService } from './local.service';

describe('AuthInterceptor', () => {
  let httpMock: HttpTestingController;
  let httpClient: HttpClient;
  let localServiceSpy: jasmine.SpyObj<LocalService>;
  let routerSpy: { navigate: jasmine.Spy; url: string };
  let toastrSpy: jasmine.SpyObj<ToastrService>;

  beforeEach(() => {
    localServiceSpy = jasmine.createSpyObj('LocalService', ['getAuthToken', 'removeAuthToken']);
    routerSpy = {
      navigate: jasmine.createSpy('navigate'),
      url: '/admin/dashboard'
    };
    toastrSpy = jasmine.createSpyObj('ToastrService', ['error']);

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [
        { provide: HTTP_INTERCEPTORS, useClass: AuthInterceptor, multi: true },
        { provide: LocalService, useValue: localServiceSpy },
        { provide: Router, useValue: routerSpy },
        { provide: ToastrService, useValue: toastrSpy }
      ]
    });

    httpMock = TestBed.inject(HttpTestingController);
    httpClient = TestBed.inject(HttpClient);
  });

  afterEach(() => {
    httpMock.verify();
  });

  it('should attach Bearer Authorization header when token exists', () => {
    localServiceSpy.getAuthToken.and.returnValue('sample_token_xyz');

    httpClient.get('/api/test').subscribe();

    const req = httpMock.expectOne('/api/test');
    expect(req.request.headers.get('Authorization')).toBe('Bearer sample_token_xyz');
    req.flush({});
  });

  it('should clear token and redirect to /admin-login on 401 Unauthorized', () => {
    localServiceSpy.getAuthToken.and.returnValue('expired_token');

    httpClient.get('/api/protected').subscribe({
      next: () => fail('should have failed with 401'),
      error: (err) => {
        expect(err.status).toBe(401);
      }
    });

    const req = httpMock.expectOne('/api/protected');
    req.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });

    expect(localServiceSpy.removeAuthToken).toHaveBeenCalled();
    expect(toastrSpy.error).toHaveBeenCalled();
    expect(routerSpy.navigate).toHaveBeenCalledWith(['/admin-login']);
  });

  it('should prevent redirect loop if 401 occurs when already on /admin-login', () => {
    routerSpy.url = '/admin-login';
    localServiceSpy.getAuthToken.and.returnValue('some_token');

    httpClient.get('/api/protected').subscribe({
      next: () => fail('should have failed with 401'),
      error: (err) => {
        expect(err.status).toBe(401);
      }
    });

    const req = httpMock.expectOne('/api/protected');
    req.flush('Unauthorized', { status: 401, statusText: 'Unauthorized' });

    expect(localServiceSpy.removeAuthToken).toHaveBeenCalled();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
  });

  it('should treat 403 as authorization failure without clearing token or redirecting', () => {
    localServiceSpy.getAuthToken.and.returnValue('valid_token_regular_user');

    httpClient.get('/api/admin-only').subscribe({
      next: () => fail('should have failed with 403'),
      error: (err) => {
        expect(err.status).toBe(403);
      }
    });

    const req = httpMock.expectOne('/api/admin-only');
    req.flush('Forbidden', { status: 403, statusText: 'Forbidden' });

    expect(localServiceSpy.removeAuthToken).not.toHaveBeenCalled();
    expect(routerSpy.navigate).not.toHaveBeenCalled();
    expect(toastrSpy.error).toHaveBeenCalledWith('Access denied. You do not have permission to perform this action.');
  });
});
