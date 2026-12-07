export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const address = req.query.address;

  if (!/^0x[a-fA-F0-9]{40}$/.test(address || '')) {
    return res.status(400).json({ error: 'Invalid wallet address' });
  }

  const apiKey = process.env.ALCHEMY_API_KEY;

  if (!apiKey) {
    return res.status(500).json({ error: 'Server configuration error' });
  }

  const endpoint =
    `https://eth-mainnet.g.alchemy.com/v2/${apiKey}`;

  async function getTransfers(direction) {
    const response = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jsonrpc: '2.0',
        id: 1,
        method: 'alchemy_getAssetTransfers',
        params: [{
          fromBlock: '0x0',
          toBlock: 'latest',
          [direction]: address,
          category: [
            'external',
            'internal',
            'erc20',
            'erc721',
            'erc1155'
          ],
          withMetadata: true,
          excludeZeroValue: true,
          maxCount: '0x14',
          order: 'desc'
        }]
      })
    });

    if (!response.ok) {
      throw new Error('Transaction lookup failed');
    }

    const data = await response.json();

    if (data.error) {
      throw new Error('Transaction lookup failed');
    }

    return data.result?.transfers || [];
  }

  try {
    const [sent, received] = await Promise.all([
      getTransfers('fromAddress'),
      getTransfers('toAddress')
    ]);

    const unique = new Map();

    [...sent, ...received].forEach((tx) => {
      const key = `${tx.hash}-${tx.uniqueId || tx.category}`;
      unique.set(key, tx);
    });

    const transactions = [...unique.values()]
      .sort((a, b) =>
        new Date(b.metadata?.blockTimestamp || 0) -
        new Date(a.metadata?.blockTimestamp || 0)
      );

    return res.status(200).json({
      address,
      transactions
    });
  } catch (error) {
    return res.status(502).json({
      error: 'Could not retrieve transaction history'
    });
  }
}
