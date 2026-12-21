// Selected fields from the three public Testnet payment operations on 20 Dec 2026.
// Used only in offline tests. Never loaded by the website.
const dest = 'GBZNSC62ZJJ72IR745JYHVWDFYTJRR72SPGLABSINNFKFWFOM2MQ6NM2';
const memo = 'OI-demo-f811b323';
export const sample = {
  invoice: {
    dest,
    memo,
    amount: '1.2',
    label: 'Demo order: coffee wholesale',
    after: '2026-12-20T23:12:49.641Z',
  },
  hashes: [
    '8cd8e6de9d890afca2f9271d8dbd9c5a76d691d51b80783fcf00435020e20b12',
    'cbcc548e1db6079c89839e190c3818ebddec2056b3cce0c16658a7baa4327ab0',
  ],
  reviewHash: '014b3eca02cc9f66915cc304e9aa43f5974f63f30e4ab0cd6000cf6df00cc13a',
};
export const records = [...sample.hashes, sample.reviewHash]
  .map((hash, i) => {
    const created_at = '2026-12-20T23:' + ['13:06', '13:11', '22:51'][i] + 'Z';
    return {
      id: ['27302875172499457', '27302879467442177', '27303377683623937'][i],
      type: 'payment',
      transaction_hash: hash,
      asset_type: 'native',
      to: dest,
      transaction_successful: true,
      amount: ['0.4000000', '0.8000000', '0.2000000'][i],
      created_at,
      transaction: {
        hash,
        created_at,
        successful: true,
        operation_count: 1,
        ...(i === 2 ? { memo_type: 'none' } : { memo_type: 'text', memo }),
      },
    };
  })
  .reverse();
