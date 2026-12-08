import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthGuard } from './auth.guard';
import { LocalService } from './local.service';

describe('AuthGuard', () => {
  let guard: AuthGuard;
  let localServiceSpy: jasmine.SpyObj<LocalService>;
  let routerSpy: jasmine.SpyObj<Router>;

  beforeEach(() => {
    localServiceSpy = jasmine.createSpyObj('LocalService', ['getAuthToken']);
    routerSpy = jasmine.createSpyObj('Router', ['createUrlTree']);

    TestBed.configureTestingModule({
      providers: [
        AuthGuard,
        { provide: LocalService, useValue: localServiceSpy },
        { provide: Router, useValue: routerSpy }
      ]
    });

    guard = TestBed.inject(AuthGuard);
  });

  it('should be created', () => {
    expect(guard).toBeTruthy();
  });

  it('should allow navigation when valid auth token exists', () => {
    localServiceSpy.getAuthToken.and.returnValue('valid.jwt.token');
    const result = guard.canActivate({} as any, {} as any);
    expect(result).toBeTrue();
  });

  it('should redirect to /admin-login when auth token is missing', () => {
    localServiceSpy.getAuthToken.and.returnValue('');
    guard.canActivate({} as any, {} as any);
    expect(routerSpy.createUrlTree).toHaveBeenCalledWith(['/admin-login']);
  });
});
