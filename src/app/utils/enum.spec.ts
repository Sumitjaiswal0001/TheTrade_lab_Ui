import { Status } from './enum';

describe('Enums', () => {
  it('should define active status as 1', () => {
    expect(Status.Active).toBe(1);
  });
});
