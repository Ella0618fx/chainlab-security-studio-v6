import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { mainnet, sepolia, arbitrum, optimism, polygon, base, bsc, avalanche } from '@reown/appkit/networks';
import { BrowserProvider, formatEther } from 'ethers';

const PROJECT_ID = '92e8114859c4f101af2b4d8f4a1fba84';

const appKit = createAppKit({
  adapters: [new EthersAdapter()],
  // EVM networks supported by this EthersAdapter configuration.
  networks: [mainnet, arbitrum, optimism, polygon, base, bsc, avalanche, sepolia],
  defaultNetwork: mainnet,
  projectId: PROJECT_ID,
  metadata: {
    name: 'ChainLab',
    description: 'Web3 Security Studio',
    url: window.location.origin,
    icons: []
  },

  // Keep the complete wallet directory available. These wallets are
  // promoted to the top; they are not an allow-list.
  allWallets: 'SHOW',
  enableWallets: true,
  featuredWalletIds: [
    'c57ca95b47569778a828d19178114f4db188b89b763c899ba0be274e97267d96', // MetaMask
    '4622a2b2d6af1c9844944291e5e7351a6aa24cd7b23099efac1b2fd875da31a0', // Trust Wallet
    '1ae92b26df02f0abca6304df07debccd18262fdf5fe82daa81593582dac9a369', // Rainbow
    'fbc8d86ad914ebd733fec4812b4b7af5ca709fdd9e75a930115e5baa02c4ef4c', // Rabby
    'fd20dc426fb37566d803205b19bbc1d4096b248ac04548e3cfb6b3a38bd033aa'  // Coinbase Wallet
  ],

  // Discover browser wallets and allow WalletConnect mobile hand-off.
  enableEIP6963: true,
  enableInjected: true,
  enableWalletConnect: true,

  themeMode: 'dark',
  themeVariables: {
    '--w3m-accent': '#568cff'
  },
  features: {
    analytics: false
  }
});

const connectButton = document.getElementById('connectButton');
const walletStatus = document.getElementById('walletStatus');
const walletCount = document.getElementById('walletCount');
const networkText = document.querySelector('.grid .card:nth-child(2) p');
const loadTransactionsButton = document.getElementById('loadTransactionsButton');
const transactionStatus = document.getElementById('transactionStatus');
const transactionList = document.getElementById('transactionList');

const walletDetails = document.createElement('div');
walletDetails.style.marginTop = '12px';
walletDetails.style.color = '#35d49a';
walletStatus.after(walletDetails);

const balanceDisplay = document.createElement('p');
balanceDisplay.textContent = 'Native balance: Not connected';
walletDetails.after(balanceDisplay);

let currentAccount = null;
let activeProvider = null;
let currentChainId = null;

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

function showConnected(address, provider) {
  currentAccount = address;
  activeProvider = provider;
  walletStatus.textContent = 'Wallet connected';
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
    networkText.textContent = currentChainId === 1
      ? 'Ethereum Mainnet'
      : currentChainId === 11155111
        ? 'Sepolia Testnet'
        : network.name || ('Chain ' + currentChainId);
  }

  return { provider, chainId: currentChainId };
}

async function refreshWalletDetails() {
  if (!currentAccount || !activeProvider) return;

  try {
    const { provider, chainId } = await getNetworkAndProvider();
    const balance = await provider.getBalance(currentAccount);
    const symbol = chainId === 1 || chainId === 11155111 ? 'ETH' : 'native';
    balanceDisplay.textContent =
      'Native balance: ' + Number(formatEther(balance)).toFixed(6) + ' ' + symbol;
  } catch (error) {
    console.error('Wallet details error:', error);
    balanceDisplay.textContent = 'Native balance: Could not load';
  }
}

/*
 * Important: open AppKit synchronously inside the actual button click.
 * Do not await eth_requestAccounts or inspect window.ethereum first:
 * doing so can lose the browser's user-gesture permission to open the modal.
 */
connectButton.addEventListener('click', () => {
  walletStatus.textContent = 'Opening wallet selection...';
  try {
    appKit.open({ view: 'Connect' });
  } catch (error) {
    console.error('Could not open Reown AppKit:', error);
    walletStatus.textContent = 'Wallet selector could not open. Refresh and try again.';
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
    showConnected(account.address, provider);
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
        'Transaction history is currently available on Ethereum Mainnet only. Switch networks to Ethereum Mainnet.';
      return;
    }

    transactionStatus.textContent = 'Loading public transaction history...';
    const response = await fetch(
      '/api/transactions?address=' + encodeURIComponent(currentAccount)
    );
    const data = await response.json();

    if (!response.ok) {
      throw new Error(data.error || 'Transaction lookup failed');
    }

    if (!Array.isArray(data.transactions) || data.transactions.length === 0) {
      transactionStatus.textContent = 'No transactions found in the returned results.';
      return;
    }

    transactionStatus.textContent =
      'Recent public transactions: ' + data.transactions.length;

    data.transactions.forEach((tx) => {
      const item = document.createElement('div');
      item.className = 'transaction';

      const direction =
        tx.from?.toLowerCase() === currentAccount.toLowerCase()
          ? 'Sent'
          : 'Received';

      const heading = document.createElement('strong');
      heading.textContent = direction + ' · ' + (tx.asset || tx.category || 'Transfer');

      const amount = document.createElement('p');
      amount.textContent = 'Amount: ' +
        (tx.value === null || tx.value === undefined ? 'Not available' : tx.value);

      const date = document.createElement('p');
      date.textContent = 'Date: ' + (tx.metadata?.blockTimestamp
        ? new Date(tx.metadata.blockTimestamp).toLocaleString()
        : 'Not available');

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
    transactionStatus.textContent =
      'Could not load transactions. Please try again.';
  } finally {
    loadTransactionsButton.disabled = !currentAccount;
  }
}

loadTransactionsButton.addEventListener('click', loadTransactions);
