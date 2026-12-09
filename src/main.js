import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { SolanaAdapter } from '@reown/appkit-adapter-solana';
import { BitcoinAdapter } from '@reown/appkit-adapter-bitcoin';

import {
  mainnet,
  bsc,
  polygon,
  arbitrum,
  optimism,
  base,
  avalanche,
  sepolia,
  solana,
  solanaTestnet,
  solanaDevnet,
  bitcoin,
  bitcoinTestnet
} from '@reown/appkit/networks';

import { BrowserProvider, formatEther } from 'ethers';

/* -------------------------------------------------------
   CHAINLAB / REOWN CONFIGURATION
------------------------------------------------------- */

const PROJECT_ID = '92e8114859c4f101af2b4d8f4a1fba84';

if (!PROJECT_ID) {
  throw new Error('Reown Project ID is missing.');
}

const evmNetworks = [
  mainnet,
  bsc,
  polygon,
  arbitrum,
  optimism,
  base,
  avalanche,
  sepolia
];

const solanaNetworks = [
  solana,
  solanaTestnet,
  solanaDevnet
];

const bitcoinNetworks = [
  bitcoin,
  bitcoinTestnet
];

const networks = [
  ...evmNetworks,
  ...solanaNetworks,
  ...bitcoinNetworks
];

const ethersAdapter = new EthersAdapter({
  networks: evmNetworks,
  projectId: PROJECT_ID
});

const solanaAdapter = new SolanaAdapter();

const bitcoinAdapter = new BitcoinAdapter({
  projectId: PROJECT_ID
});

const appKit = createAppKit({
  adapters: [
    ethersAdapter,
    solanaAdapter,
    bitcoinAdapter
  ],
  networks,
  projectId: PROJECT_ID,
  defaultNetwork: mainnet,
  metadata: {
    name: 'ChainLab',
    description: 'Web3 Security Studio',
    url: 'https://chainlab-security-studio-v6.vercel.app',
    icons: []
  },
  themeMode: 'dark',
  themeVariables: {
    '--w3m-accent': '#568cff',
    '--w3m-border-radius-master': '8px'
  },
  features: {
    analytics: false,
    email: false,
    socials: []
  }
});

/* -------------------------------------------------------
   DASHBOARD ELEMENTS
------------------------------------------------------- */

const connectButton = document.getElementById('connectButton');
const walletStatus = document.getElementById('walletStatus');
const walletCount = document.getElementById('walletCount');
const networkCard = document.querySelector('.grid .card:nth-child(2)');
const networkValue = networkCard?.querySelector('.value');
const networkText = networkCard?.querySelector('p');

const loadTransactionsButton =
  document.getElementById('loadTransactionsButton');
const transactionStatus =
  document.getElementById('transactionStatus');
const transactionList =
  document.getElementById('transactionList');

if (!connectButton || !walletStatus || !walletCount) {
  throw new Error('Required ChainLab dashboard elements were not found.');
}

if (networkValue) {
  networkValue.textContent = String(networks.length);
}
if (networkText) {
  networkText.textContent =
    '8 EVM networks · 3 Solana networks · 2 Bitcoin networks';
}

/* -------------------------------------------------------
   WALLET STATUS DISPLAY
------------------------------------------------------- */

const walletDetails = document.createElement('div');
walletDetails.style.marginTop = '12px';
walletDetails.style.color = '#35d49a';
walletDetails.style.overflowWrap = 'anywhere';
walletStatus.after(walletDetails);

const balanceDisplay = document.createElement('p');
balanceDisplay.textContent = 'Native balance: Not connected';
walletDetails.after(balanceDisplay);

let currentAccount = null;
let currentNamespace = null;
let currentCaipAddress = null;
let currentChainId = null;
let evmProvider = null;

function shortAddress(address) {
  if (!address || address.length < 14) return address || '';
  return address.slice(0, 7) + '...' + address.slice(-5);
}

function namespaceLabel(namespace) {
  const labels = {
    eip155: 'EVM',
    solana: 'Solana',
    bip122: 'Bitcoin',
    cosmos: 'Cosmos'
  };
  return labels[namespace] || namespace || 'Wallet';
}

function updateWalletDisplay(address, namespace, caipAddress = '') {
  currentAccount = address || null;
  currentNamespace = namespace || null;
  currentCaipAddress = caipAddress || '';

  if (!address) {
    disconnectDisplay();
    return;
  }

  walletStatus.textContent = 'Wallet connected';
  walletDetails.textContent =
    namespaceLabel(namespace) + ' address: ' + shortAddress(address);
  walletCount.textContent = '1';

  if (loadTransactionsButton) {
    loadTransactionsButton.disabled = namespace !== 'eip155';
  }

  if (transactionStatus) {
    transactionStatus.textContent =
      namespace === 'eip155'
        ? 'EVM wallet connected. Load public transaction history.'
        : 'Connected. This transaction-history panel currently supports EVM addresses only.';
  }

  if (namespace === 'eip155') {
    refreshEvmBalance();
  } else {
    balanceDisplay.textContent =
      'Native balance: ' + namespaceLabel(namespace) +
      ' balance lookup is not yet enabled in this panel.';
  }
}

function disconnectDisplay() {
  currentAccount = null;
  currentNamespace = null;
  currentCaipAddress = '';
  currentChainId = null;

  walletStatus.textContent = 'No wallet connected';
  walletDetails.textContent = '';
  balanceDisplay.textContent = 'Native balance: Not connected';
  walletCount.textContent = '0';

  if (loadTransactionsButton) {
    loadTransactionsButton.disabled = true;
  }
  if (transactionStatus) {
    transactionStatus.textContent = 'Connect an EVM wallet first.';
  }
  if (transactionList) {
    transactionList.replaceChildren();
  }
}

/* -------------------------------------------------------
   CONNECT / DISCONNECT
------------------------------------------------------- */

connectButton.addEventListener('click', async () => {
  try {
    connectButton.disabled = true;
    walletStatus.textContent = 'Opening Reown wallet selector...';
    await appKit.open();
  } catch (error) {
    console.error('Could not open Reown AppKit:', error);
    walletStatus.textContent =
      'Could not open wallet selection. Please try again.';
  } finally {
    connectButton.disabled = false;
  }
});

/* -------------------------------------------------------
   APPKIT PROVIDER SUBSCRIPTION
   Providers are keyed by namespace: eip155, solana, bip122.
------------------------------------------------------- */

appKit.subscribeProviders((providers) => {
  evmProvider = providers?.eip155 || null;

  if (currentAccount && currentNamespace === 'eip155') {
    refreshEvmBalance();
  }
});

/* -------------------------------------------------------
   APPKIT ACCOUNT SUBSCRIPTION
------------------------------------------------------- */

appKit.subscribeAccount((account) => {
  const caipAddress = account?.caipAddress || '';
  const address = account?.address || '';
  const namespace =
    caipAddress.includes(':')
      ? caipAddress.split(':')[0]
      : account?.chainNamespace || null;

  if (account?.isConnected && address && namespace) {
    updateWalletDisplay(address, namespace, caipAddress);
  } else {
    disconnectDisplay();
  }
});

/* -------------------------------------------------------
   APPKIT NETWORK SUBSCRIPTION
------------------------------------------------------- */

appKit.subscribeNetwork((networkState) => {
  const caipNetwork = networkState?.caipNetwork;
  const namespace = caipNetwork?.chainNamespace || '';
  const chainName = caipNetwork?.name || 'Network not selected';

  if (namespace === 'eip155' && caipNetwork?.id) {
    currentChainId = Number(caipNetwork.id);
  }

  if (networkText) {
    networkText.textContent =
      chainName + (namespace ? ' · ' + namespace : '');
  }

  if (currentAccount && currentNamespace === 'eip155') {
    refreshEvmBalance();
  }
});

/* -------------------------------------------------------
   EVM NATIVE BALANCE
------------------------------------------------------- */

function currencyForChain(chainId) {
  const symbols = {
    1: 'ETH',
    56: 'BNB',
    137: 'POL',
    42161: 'ETH',
    10: 'ETH',
    8453: 'ETH',
    43114: 'AVAX',
    11155111: 'ETH'
  };
  return symbols[chainId] || 'native token';
}

async function refreshEvmBalance() {
  if (!currentAccount || currentNamespace !== 'eip155') return;

  try {
    if (!evmProvider) {
      balanceDisplay.textContent =
        'Native balance: Waiting for EVM wallet provider...';
      return;
    }

    const provider = new BrowserProvider(evmProvider);
    const network = await provider.getNetwork();
    currentChainId = Number(network.chainId);

    const balance = await provider.getBalance(currentAccount);
    const symbol = currencyForChain(currentChainId);

    balanceDisplay.textContent =
      'Native balance: ' +
      Number(formatEther(balance)).toFixed(6) +
      ' ' + symbol;
  } catch (error) {
    console.error('EVM balance lookup failed:', error);
    balanceDisplay.textContent =
      'Native balance: Could not load from this network.';
  }
}

/* -------------------------------------------------------
   PUBLIC EVM TRANSACTION HISTORY
   Existing API endpoint is retained; it must support the
   requested EVM chain on the server to return its history.
------------------------------------------------------- */

async function loadTransactions() {
  if (!currentAccount || currentNamespace !== 'eip155') {
    transactionStatus.textContent =
      'Connect an EVM wallet to load this transaction history.';
    return;
  }

  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Loading public transaction history...';
  transactionList.replaceChildren();

  try {
    const response = await fetch(
      '/api/transactions?address=' + encodeURIComponent(currentAccount) +
      '&chainId=' + encodeURIComponent(String(currentChainId || 1))
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Transaction lookup failed.');
    }

    if (!Array.isArray(data.transactions) || data.transactions.length === 0) {
      transactionStatus.textContent =
        'No transactions found in the returned results.';
      return;
    }

    transactionStatus.textContent =
      'Recent public transactions: ' + data.transactions.length;

    const explorerByChain = {
      1: 'https://etherscan.io/tx/',
      56: 'https://bscscan.com/tx/',
      137: 'https://polygonscan.com/tx/',
      42161: 'https://arbiscan.io/tx/',
      10: 'https://optimistic.etherscan.io/tx/',
      8453: 'https://basescan.org/tx/',
      43114: 'https://snowtrace.io/tx/',
      11155111: 'https://sepolia.etherscan.io/tx/'
    };

    const explorer = explorerByChain[currentChainId] || explorerByChain[1];

    data.transactions.forEach((tx) => {
      const item = document.createElement('div');
      item.className = 'transaction';

      const direction =
        tx.from?.toLowerCase() === currentAccount.toLowerCase()
          ? 'Sent'
          : 'Received';

      const heading = document.createElement('strong');
      heading.textContent =
        direction + ' · ' + (tx.asset || tx.category || 'Transfer');

      const amount = document.createElement('p');
      amount.textContent =
        'Amount: ' +
        (tx.value === null || tx.value === undefined
          ? 'Not available'
          : tx.value);

      const date = document.createElement('p');
      date.textContent =
        'Date: ' +
        (tx.metadata?.blockTimestamp
          ? new Date(tx.metadata.blockTimestamp).toLocaleString()
          : 'Not available');

      item.append(heading, amount, date);

      if (tx.hash) {
        const link = document.createElement('a');
        link.href = explorer + encodeURIComponent(tx.hash);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'View transaction';
        item.appendChild(link);
      }

      transactionList.appendChild(item);
    });
  } catch (error) {
    console.error('Transaction history error:', error);
    transactionStatus.textContent =
      'Could not load transactions. Check the API configuration and try again.';
  } finally {
    loadTransactionsButton.disabled =
      !currentAccount || currentNamespace !== 'eip155';
  }
}

if (loadTransactionsButton) {
  loadTransactionsButton.disabled = true;
  loadTransactionsButton.addEventListener('click', loadTransactions);
}

/* -------------------------------------------------------
   OPTIONAL COSMOS / KEPLR CONNECTION
   Keplr is separate from AppKit. Read-only account access.
------------------------------------------------------- */

const cosmosButton = document.createElement('button');
cosmosButton.type = 'button';
cosmosButton.textContent = 'Connect Keplr (Cosmos)';
cosmosButton.style.marginTop = '12px';
cosmosButton.style.marginLeft = '8px';
connectButton.after(cosmosButton);

cosmosButton.addEventListener('click', async () => {
  try {
    if (!window.keplr) {
      walletStatus.textContent =
        'Keplr not detected. Open ChainLab in the Keplr wallet browser or install Keplr.';
      return;
    }

    walletStatus.textContent = 'Requesting Cosmos Hub account access...';

    const chainId = 'cosmoshub-4';
    await window.keplr.enable(chainId);

    const signer = window.keplr.getOfflineSigner(chainId);
    const accounts = await signer.getAccounts();

    if (!accounts?.length) {
      throw new Error('Keplr did not return an account.');
    }

    updateWalletDisplay(accounts[0].address, 'cosmos', 'cosmos:' + chainId);
    transactionStatus.textContent =
      'Cosmos Hub account connected. No signing request was made.';
  } catch (error) {
    console.error('Keplr connection failed:', error);
    walletStatus.textContent =
      'Keplr connection was not completed.';
  }
});

/* -------------------------------------------------------
   RESTORE EXISTING APPKIT SESSION
------------------------------------------------------- */

try {
  const initialAccount = appKit.getAccount({ chainNamespace: 'eip155' });

  if (initialAccount?.isConnected && initialAccount.address) {
    const caipAddress = initialAccount.caipAddress || '';
    const namespace = caipAddress.split(':')[0] || 'eip155';

    updateWalletDisplay(
      initialAccount.address,
      namespace,
      caipAddress
    );
  }
} catch (error) {
  console.info('No existing AppKit session to restore.');
}

console.info(
  'ChainLab AppKit initialized for EVM, Solana and Bitcoin; Keplr is available as a separate Cosmos connection.'
);
console.info('ChainLab does not request seed phrases or private keys.');
