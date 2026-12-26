import { invoiceCollection } from './collection-status';

describe('invoiceCollection', () => {
  it('a cash sale collected at posting is paid', () => {
    expect(invoiceCollection({ total: '1000', paidAtPosting: '1000', receivable: '0', openReceivable: '0' })).toEqual({
      status: 'PAID', total: '1000.00', collected: '1000.00', remaining: '0.00',
    });
  });

  it('a credit sale with nothing collected is unpaid', () => {
    expect(invoiceCollection({ total: '1000', paidAtPosting: '0', receivable: '1000', openReceivable: '1000' })).toMatchObject({
      status: 'UNPAID', collected: '0.00', remaining: '1000.00',
    });
  });

  it('upfront cash on a credit sale counts as collected immediately', () => {
    expect(invoiceCollection({ total: '1000', paidAtPosting: '300', receivable: '700', openReceivable: '700' })).toMatchObject({
      status: 'PARTIAL', collected: '300.00', remaining: '700.00',
    });
  });

  it('later FIFO settlement moves a credit invoice to partial, then paid', () => {
    expect(invoiceCollection({ total: '1000', paidAtPosting: '0', receivable: '1000', openReceivable: '400' })).toMatchObject({
      status: 'PARTIAL', collected: '600.00', remaining: '400.00',
    });
    expect(invoiceCollection({ total: '1000', paidAtPosting: '0', receivable: '1000', openReceivable: '0' })).toMatchObject({
      status: 'PAID', collected: '1000.00', remaining: '0.00',
    });
  });

  it('upfront cash plus later settlement never exceeds the invoice total', () => {
    expect(invoiceCollection({ total: '1000', paidAtPosting: '300', receivable: '700', openReceivable: '0' })).toMatchObject({
      status: 'PAID', collected: '1000.00', remaining: '0.00',
    });
  });

  it('an open amount larger than the receivable is clamped to the receivable', () => {
    expect(invoiceCollection({ total: '1000', paidAtPosting: '0', receivable: '500', openReceivable: '900' })).toMatchObject({
      status: 'UNPAID', collected: '0.00', remaining: '1000.00',
    });
  });

  it('settled amounts above the total are capped at the total', () => {
    expect(invoiceCollection({ total: '1000', paidAtPosting: '1000', receivable: '0', openReceivable: '0' }).collected).toBe('1000.00');
  });
});
