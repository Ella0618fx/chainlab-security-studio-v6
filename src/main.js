import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { mainnet, sepolia, arbitrum, optimism, polygon, base, bsc, avalanche } from '@reown/appkit/networks';
import { createEVMClient } from '@metamask/connect-evm';
import { BrowserProvider, formatEther } from 'ethers';

const PROJECT_ID = '92e8114859c4f101af2b4d8f4a1fba84';
const CHAIN_IDS = ['0x1', '0xa4b1', '0xa', '0x89', '0x2105', '0x38', '0xa86a', '0xaa36a7'];

const appKit = createAppKit({
  adapters: [new EthersAdapter()],
  networks: [mainnet, arbitrum, optimism, polygon, base, bsc, avalanche, sepolia],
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
const metamaskButton = document.getElementById('metamaskButton');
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
let currentChainId = null;
let metamaskClient = null;
let metamaskProvider = null;

const rpcNetworks = {
  '0x1': 'https://ethereum-rpc.publicnode.com',
  '0xa4b1': 'https://arbitrum-one-rpc.publicnode.com',
  '0xa': 'https://optimism-rpc.publicnode.com',
  '0x89': 'https://polygon-bor-rpc.publicnode.com',
  '0x2105': 'https://base-rpc.publicnode.com',
  '0x38': 'https://bsc-rpc.publicnode.com',
  '0xa86a': 'https://avalanche-c-chain-rpc.publicnode.com',
  '0xaa36a7': 'https://ethereum-sepolia-rpc.publicnode.com'
};

function showDisconnected() {
  currentAccount = null;
  activeProvider = null;
  currentChainId = null;
  walletStatus.textContent = 'No wallet connected';
  walletDetails.textContent = '';
  balanceDisplay.textContent = 'Native balance: Not connected';
  walletCount.textContent = '0';
  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Connect your wallet first.';
  transactionList.replaceChildren();
}

function showConnected(address, provider, source) {
  currentAccount = address;
  activeProvider = provider;
  walletStatus.textContent = 'Wallet connected' + (source ? ' · ' + source : '');
  walletDetails.textContent = 'Address: ' + address;
  walletCount.textContent = '1';
  loadTransactionsButton.disabled = false;
  transactionStatus.textContent = 'Ready to load public transactions.';
  refreshWalletDetails();
}

async function getNetworkAndProvider() {
  if (!activeProvider) throw new Error('Wallet provider is not available.');
  const provider = new BrowserProvider(activeProvider);
  const network = await provider.getNetwork();
  currentChainId = Number(network.chainId);
  if (networkText) {
    const names = {
      1: 'Ethereum Mainnet', 42161: 'Arbitrum', 10: 'Optimism',
      137: 'Polygon', 8453: 'Base', 56: 'BNB Chain',
      43114: 'Avalanche', 11155111: 'Sepolia Testnet'
    };
    networkText.textContent = names[currentChainId] || network.name || ('Chain ' + currentChainId);
  }
  return { provider, chainId: currentChainId };
}

async function refreshWalletDetails() {
  if (!currentAccount || !activeProvider) return;
  try {
    const { provider, chainId } = await getNetworkAndProvider();
    const balance = await provider.getBalance(currentAccount);
    const symbol = ({ 56: 'BNB', 137: 'POL', 43114: 'AVAX' })[chainId] ||
      (chainId === 1 || chainId === 11155111 || chainId === 42161 ||
       chainId === 10 || chainId === 8453 ? 'ETH' : 'native');
    balanceDisplay.textContent =
      'Native balance: ' + Number(formatEther(balance)).toFixed(6) + ' ' + symbol;
  } catch (error) {
    console.error('Wallet details error:', error);
    balanceDisplay.textContent = 'Native balance: Could not load';
  }
}

connectButton.addEventListener('click', () => {
  walletStatus.textContent = 'Opening wallet selection...';
  try {
    appKit.open({ view: 'Connect' });
  } catch (error) {
    console.error('Could not open Reown AppKit:', error);
    walletStatus.textContent = 'Wallet selector could not open. Refresh and try again.';
  }
});

async function prepareMetaMask() {
  try {
    metamaskClient = await createEVMClient({
      dapp: { name: 'ChainLab', url: window.location.origin },
      api: { supportedNetworks: rpcNetworks },
      analytics: { enabled: false }
    });
    metamaskProvider = metamaskClient.getProvider();
    metamaskProvider.on?.('accountsChanged', (accounts) => {
      if (accounts?.length) showConnected(accounts[0], metamaskProvider, 'MetaMask');
      else showDisconnected();
    });
    metamaskProvider.on?.('chainChanged', () => refreshWalletDetails());
    metamaskButton.disabled = false;
    metamaskButton.textContent = 'Connect MetaMask';
  } catch (error) {
    console.error('MetaMask Connect initialization failed:', error);
    metamaskButton.disabled = true;
    metamaskButton.textContent = 'MetaMask connection unavailable';
    walletStatus.textContent = 'MetaMask connector could not initialize. Other wallets remain available.';
  }
}

metamaskButton.addEventListener('click', async () => {
  if (!metamaskClient) {
    walletStatus.textContent = 'Preparing MetaMask connection. Please tap again in a moment.';
    return;
  }
  metamaskButton.disabled = true;
  walletStatus.textContent = 'Opening MetaMask... approve the connection in the wallet app.';
  try {
    const { accounts } = await metamaskClient.connect({ chainIds: CHAIN_IDS });
    if (!accounts?.length) throw new Error('MetaMask returned no account.');
    showConnected(accounts[0], metamaskProvider, 'MetaMask Connect');
  } catch (error) {
    console.error('MetaMask Connect error:', error);
    if (error?.code === 4001) walletStatus.textContent = 'Connection request was declined.';
    else if (error?.code === -32002) walletStatus.textContent = 'A MetaMask request is already pending. Open MetaMask and check it.';
    else walletStatus.textContent = 'MetaMask did not complete the connection. Try opening ChainLab in MetaMask browser.';
  } finally {
    metamaskButton.disabled = false;
  }
});

appKit.subscribeAccount(async (account) => {
  if (!account?.isConnected || !account.address) {
    if (!currentAccount) return;
    showDisconnected();
    return;
  }
  try {
    const provider = await appKit.getWalletProvider();
    if (!provider) {
      walletStatus.textContent = 'Wallet connected, waiting for provider...';
      return;
    }
    showConnected(account.address, provider, 'Reown');
  } catch (error) {
    console.error('Could not get connected wallet provider:', error);
    walletStatus.textContent = 'Wallet connected, but provider setup failed.';
  }
});

appKit.subscribeNetwork(() => {
  if (currentAccount) refreshWalletDetails();
});

async function loadTransactions() {
  if (!currentAccount) return;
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
    loadTransactionsButton.disabled = !currentAccount;
  }
}

loadTransactionsButton.addEventListener('click', loadTransactions);
prepareMetaMask();
