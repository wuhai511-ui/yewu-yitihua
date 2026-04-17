import { describe, it, expect, vi } from 'vitest';
import { FileProcessor } from '../../src/services/file-processor.js';

const mockPool = {
  query: vi.fn().mockResolvedValue({ rows: [] }),
  connect: async () => ({
    query: async () => ({ rows: [] }),
    release: () => {},
  }),
  end: async () => {},
};

describe('FileProcessor BUSINESS_ORDER persistence', () => {
  it('stores BUSINESS_ORDER with fallback trans_date and file_id', async () => {
    const processor = new FileProcessor(mockPool as any);
    const merchantUpsert = vi.fn().mockResolvedValue({ id: 'merchant_001' });
    const businessOrderUpsert = vi.fn().mockResolvedValue({});

    processor.setPrisma({
      merchant: { upsert: merchantUpsert },
      businessOrder: { upsert: businessOrderUpsert },
    } as any);

    const content = `璁㈠崟缂栧彿|璁㈠崟閲戦
ORD001|123.45`;

    const result = await processor.processBuffer(content, 'orders.txt', 'upload', 'BUSINESS_ORDER');

    expect(result.success).toBe(true);
    expect(result.fileId).toBeDefined();
    expect(merchantUpsert).toHaveBeenCalledTimes(1);
    expect(businessOrderUpsert).toHaveBeenCalledTimes(1);

    const firstCall = businessOrderUpsert.mock.calls[0][0];
    expect(firstCall.create.order_no).toBe('ORD001');
    expect(firstCall.create.trans_date).toBe('');
    expect(firstCall.create.file_id).toBe(result.fileId);
    expect(firstCall.update.trans_date).toBe('');
    expect(firstCall.update.file_id).toBe(result.fileId);
  });
});
