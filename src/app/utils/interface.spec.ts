import { KeyValueModel } from './interface';

describe('Interfaces', () => {
  it('should accept valid KeyValueModel', () => {
    const item: KeyValueModel = { Key: 1, Value: 'Active' };
    expect(item.Key).toBe(1);
    expect(item.Value).toBe('Active');
  });
});
