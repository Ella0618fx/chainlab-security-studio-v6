import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { SolanaAdapter } from '@reown/appkit-adapter-solana';
import { BitcoinAdapter } from '@reown/appkit-adapter-bitcoin';
import {
  mainnet, sepolia, arbitrum, optimism, polygon, base, bsc, avalanche,
  solana, solanaTestnet, solanaDevnet, bitcoin, bitcoinTestnet
} from '@reown/appkit/networks';
import { BrowserProvider, formatEther } from 'ethers';

const PROJECT_ID = '92e8114859c4f101af2b4d8f4a1fba84';

const evmNetworks = [mainnet, arbitrum, optimism, polygon, base, bsc, avalanche, sepolia];
const solanaNetworks = [solana, solanaTestnet, solanaDevnet];
const bitcoinNetworks = [bitcoin, bitcoinTestnet];
const networks = [...evmNetworks, ...solanaNetworks, ...bitcoinNetworks];

const appKit = createAppKit({
  adapters: [
    new EthersAdapter(),
    new SolanaAdapter(),
    new BitcoinAdapter()
  ],
  networks,
  defaultNetwork: mainnet,
  projectId: PROJECT_ID,
  metadata: {
    name: 'ChainLab',
    description: 'Web3 Security Studio',
    url: window.location.origin,
    icons: []
  },
  allWallets: 'SHOW',
  enableWallets: true,
  featuredWalletIds: [
    'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96',
    '4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0',
    '1ae92b26df02f0abca6304df07debccd18262fdf5fe82daa81593582dac9a369',
    'fbc8d86ad914ebd733fec4812b4b7af5ca709fdd9e75a930115e5baa02c4ef4c',
    'fd20dc426fb37566d803205b19bbc1d4096b248ac04548e3cfb6b3a38bd033aa'
  ],
  enableEIP6963: true,
  enableInjected: true,
  enableWalletConnect: true,
  themeMode: 'dark',
  themeVariables: { '--w3m-accent': '#568cff' },
  features: { analytics: false }
});

const connectButton = document.getElementById('connectButton');
const walletStatus = document.getElementById('walletStatus');
const walletCount = document.getElementById('walletCount');
const networkText = document.querySelector('.grid .card:nth-child(2) p');
const loadTransactionsButton = document.getElementById('loadTransactionsButton');
const transactionStatus = document.getElementById('transactionStatus');
const transactionList = document.getElementById('transactionList');

const walletDetails = document.createElement('div');
walletDetails.style.cssText = 'margin-top:12px;color:#35d49a;overflow-wrap:anywhere';
walletStatus.after(walletDetails);

const balanceDisplay = document.createElement('p');
balanceDisplay.textContent = 'Native balance: Not connected';
walletDetails.after(balanceDisplay);

let currentAccount = null;
let activeProvider = null;
let currentNamespace = null;
let currentChainId = null;

const evmNetworkNames = {
  1: 'Ethereum Mainnet',
  42161: 'Arbitrum',
  10: 'Optimism',
  137: 'Polygon',
  8453: 'Base',
  56: 'BNB Chain',
  43114: 'Avalanche',
  11155111: 'Sepolia Testnet'
};

function namespaceFor(account) {
  return account?.chainNamespace ||
    account?.namespace ||
    account?.caipAddress?.split(':')[0] ||
    'eip155';
}

function showDisconnected() {
  currentAccount = null;
  activeProvider = null;
  currentNamespace = null;
  currentChainId = null;
  walletStatus.textContent = 'No wallet connected';
  walletDetails.textContent = '';
  balanceDisplay.textContent = 'Native balance: Not connected';
  walletCount.textContent = '0';
  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Connect your wallet first.';
  transactionList.replaceChildren();
  if (networkText) networkText.textContent = '13 supported networks';
}

function showConnected(address, namespace, provider = null) {
  currentAccount = address;
  currentNamespace = namespace;
  activeProvider = provider;
  walletStatus.textContent = 'Wallet connected · ' + namespace;
  walletDetails.textContent = 'Address: ' + address;
  walletCount.textContent = '1';
  balanceDisplay.textContent = namespace === 'eip155'
    ? 'Native balance: Loading...'
    : 'Native balance: Available in the connected wallet ecosystem';
  loadTransactionsButton.disabled = namespace !== 'eip155';
  transactionStatus.textContent = namespace === 'eip155'
    ? 'Public Ethereum transaction history is available on Ethereum Mainnet.'
    : 'Transaction history lookup is currently enabled for EVM wallets on Ethereum Mainnet.';
  if (networkText) {
    networkText.textContent = namespace === 'eip155'
      ? 'Connected EVM network will appear here'
      : namespace === 'solana'
        ? 'Solana ecosystem connected'
        : namespace === 'bip122'
          ? 'Bitcoin ecosystem connected'
          : namespace + ' ecosystem connected';
  }
  if (namespace === 'eip155' && provider) refreshWalletDetails();
}

async function getNetworkAndProvider() {
  if (currentNamespace !== 'eip155' || !activeProvider) {
    throw new Error('This feature is currently available for EVM wallets.');
  }
  const provider = new BrowserProvider(activeProvider);
  const network = await provider.getNetwork();
  currentChainId = Number(network.chainId);
  if (networkText) {
    networkText.textContent = evmNetworkNames[currentChainId] || network.name || ('EVM chain ' + currentChainId);
  }
  return { provider, chainId: currentChainId };
}

async function refreshWalletDetails() {
  if (!currentAccount || currentNamespace !== 'eip155' || !activeProvider) return;
  try {
    const { provider, chainId } = await getNetworkAndProvider();
    const balance = await provider.getBalance(currentAccount);
    const symbol = ({ 56: 'BNB', 137: 'POL', 43114: 'AVAX' })[chainId] ||
      (evmNetworkNames[chainId] ? 'ETH' : 'native');
    balanceDisplay.textContent =
      'Native balance: ' + Number(formatEther(balance)).toFixed(6) + ' ' + symbol;
  } catch (error) {
    console.error('Wallet details error:', error);
    balanceDisplay.textContent = 'Native balance: Could not load';
  }
}

connectButton.addEventListener('click', () => {
  walletStatus.textContent = 'Opening the universal wallet selector...';
  try {
    appKit.open({ view: 'Connect' });
  } catch (error) {
    console.error('Could not open Reown AppKit:', error);
    walletStatus.textContent = 'Wallet selector could not open. Refresh and try again.';
  }
});

appKit.subscribeAccount(async (account) => {
  if (!account?.isConnected || !account.address) {
    if (currentAccount) showDisconnected();
    return;
  }

  const namespace = namespaceFor(account);
  if (namespace !== 'eip155') {
    showConnected(account.address, namespace);
    return;
  }

  try {
    const provider = await appKit.getWalletProvider();
    if (!provider) {
      showConnected(account.address, namespace);
      walletStatus.textContent = 'EVM wallet connected; waiting for its provider...';
      return;
    }
    showConnected(account.address, namespace, provider);
  } catch (error) {
    console.error('Could not get EVM wallet provider:', error);
    showConnected(account.address, namespace);
    walletStatus.textContent = 'Wallet connected, but EVM provider setup failed.';
  }
});

appKit.subscribeNetwork(() => {
  if (currentAccount && currentNamespace === 'eip155') refreshWalletDetails();
});

async function loadTransactions() {
  if (!currentAccount || currentNamespace !== 'eip155') return;
  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Checking wallet network...';
  transactionList.replaceChildren();
  try {
    const { chainId } = await getNetworkAndProvider();
    if (chainId !== 1) {
      transactionStatus.textContent =
        'Transaction history is currently available on Ethereum Mainnet only. Switch to Ethereum Mainnet.';
      return;
    }
    transactionStatus.textContent = 'Loading public transaction history...';
    const response = await fetch('/api/transactions?address=' + encodeURIComponent(currentAccount));
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'Transaction lookup failed');
    if (!Array.isArray(data.transactions) || data.transactions.length === 0) {
      transactionStatus.textContent = 'No transactions found in the returned results.';
      return;
    }
    transactionStatus.textContent = 'Recent public transactions: ' + data.transactions.length;
    data.transactions.forEach((tx) => {
      const item = document.createElement('div');
      item.className = 'transaction';
      const direction = tx.from?.toLowerCase() === currentAccount.toLowerCase() ? 'Sent' : 'Received';
      const heading = document.createElement('strong');
      heading.textContent = direction + ' · ' + (tx.asset || tx.category || 'Transfer');
      const amount = document.createElement('p');
      amount.textContent = 'Amount: ' + (tx.value ?? 'Not available');
      const date = document.createElement('p');
      date.textContent = 'Date: ' + (tx.metadata?.blockTimestamp
        ? new Date(tx.metadata.blockTimestamp).toLocaleString() : 'Not available');
      item.append(heading, amount, date);
      if (tx.hash) {
        const link = document.createElement('a');
        link.href = 'https://etherscan.io/tx/' + encodeURIComponent(tx.hash);
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'View transaction on Etherscan';
        item.appendChild(link);
      }
      transactionList.appendChild(item);
    });
  } catch (error) {
    console.error('Transaction history error:', error);
    transactionStatus.textContent = 'Could not load transactions. Please try again.';
  } finally {
    loadTransactionsButton.disabled = !currentAccount || currentNamespace !== 'eip155';
  }
}

loadTransactionsButton.addEventListener('click', loadTransactions);
