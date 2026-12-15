import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';

import { ApiMutations, apiMutationsInterceptor } from './api-mutations';

describe('ApiMutations', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([apiMutationsInterceptor])),
        provideHttpClientTesting(),
      ],
    });
  });

  it('compte les modifications réussies, pas les lectures ni les échecs', async () => {
    const http = TestBed.inject(HttpClient);
    const controller = TestBed.inject(HttpTestingController);
    const mutations = TestBed.inject(ApiMutations);

    const read = firstValueFrom(http.get('/api/students/me'));
    controller.expectOne('/api/students/me').flush({});
    await read;
    expect(mutations.version()).toBe(0);

    const failed = firstValueFrom(http.post('/api/enrollments', {}));
    controller.expectOne('/api/enrollments').flush(null, { status: 409, statusText: 'Conflict' });
    await expect(failed).rejects.toBeTruthy();
    expect(mutations.version()).toBe(0);

    const upload = firstValueFrom(http.post('/api/students/me/documents', {}));
    controller.expectOne('/api/students/me/documents').flush({});
    await upload;
    expect(mutations.version()).toBe(1);
    controller.verify();
  });
});
