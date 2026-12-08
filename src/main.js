
import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { mainnet, sepolia } from '@reown/appkit/networks';
import { BrowserProvider, formatEther } from 'ethers';

const PROJECT_ID = '92e8114859c4f101af2b4d8f4a1fba84';

const appKit = createAppKit({
  adapters: [new EthersAdapter()],
  networks: [mainnet, sepolia],
  projectId: PROJECT_ID,
  metadata: {
    name: 'ChainLab',
    description: 'Web3 Security Studio',
    url: 'https://chainlab-security-studio-v6.vercel.app',
    icons: []
  },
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

const loadTransactionsButton =
  document.getElementById('loadTransactionsButton');
const transactionStatus =
  document.getElementById('transactionStatus');
const transactionList =
  document.getElementById('transactionList');

const walletDetails = document.createElement('div');
walletDetails.style.marginTop = '12px';
walletDetails.style.color = '#35d49a';
walletStatus.after(walletDetails);

const balanceDisplay = document.createElement('p');
balanceDisplay.textContent = 'ETH Balance: Not connected';
walletDetails.after(balanceDisplay);

let currentAccount = null;
let currentChainId = null;
let activeProvider = null;
let connectionSource = null;

const listeningProviders = new WeakSet();

/* Trust Wallet's own browser exposes an injected provider. */
function getTrustWalletProvider() {
  const direct = window.trustwallet?.ethereum;
  if (direct && typeof direct.request === 'function') return direct;

  const ethereum = window.ethereum;
  if (!ethereum) return null;
  if (ethereum.isTrust || ethereum.isTrustWallet) return ethereum;

  if (Array.isArray(ethereum.providers)) {
    return ethereum.providers.find(
      (provider) => provider.isTrust || provider.isTrustWallet
    ) || null;
  }
  return null;
}

function updateWallet(address, provider, source = 'injected') {
  currentAccount = address;
  activeProvider = provider;
  connectionSource = source;

  walletStatus.textContent = 'Wallet connected';
  walletDetails.textContent = 'Address: ' + address;
  walletCount.textContent = '1';

  loadTransactionsButton.disabled = false;
  transactionStatus.textContent =
    'Ready to load public transactions.';

  refreshBalance();
}

function disconnectWallet() {
  currentAccount = null;
  currentChainId = null;
  activeProvider = null;
  connectionSource = null;

  walletStatus.textContent = 'No wallet connected';
  walletDetails.textContent = '';
  balanceDisplay.textContent = 'ETH Balance: Not connected';
  walletCount.textContent = '0';

  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Connect your wallet first.';
  transactionList.replaceChildren();
}

/* Register wallet events only once per provider. */
function listenToProvider(provider, source = 'reown') {
  if (!provider || listeningProviders.has(provider)) return;

  listeningProviders.add(provider);

  provider.on?.('accountsChanged', (accounts) => {
    if (accounts && accounts.length) {
      updateWallet(accounts[0], provider, source);
    } else if (activeProvider === provider) {
      disconnectWallet();
    }
  });

  provider.on?.('chainChanged', () => {
    refreshBalance();
  });

  provider.on?.('disconnect', () => {
    if (activeProvider === provider) {
      disconnectWallet();
    }
  });
}

/* Use Trust Wallet's injected provider inside its own browser.
   In regular browsers, use Reown AppKit and WalletConnect mobile linking. */
connectButton.addEventListener('click', async () => {
  const trustProvider = getTrustWalletProvider();

  if (trustProvider) {
    try {
      walletStatus.textContent = 'Connecting to Trust Wallet...';
      const accounts = await trustProvider.request({
        method: 'eth_requestAccounts'
      });

      if (accounts && accounts.length) {
        listenToProvider(trustProvider, 'trust-injected');
        updateWallet(accounts[0], trustProvider, 'trust-injected');
      } else {
        walletStatus.textContent = 'No Trust Wallet account was returned.';
      }
    } catch (error) {
      console.error('Trust Wallet connection failed:', error);
      walletStatus.textContent = 'Trust Wallet connection was not completed.';
    }
    return;
  }

  walletStatus.textContent = 'Opening wallet selection...';
  appKit.open();
});

async function getWalletNetwork() {
  if (!activeProvider) {
    throw new Error('Wallet provider unavailable');
  }

  const provider = new BrowserProvider(activeProvider);
  const network = await provider.getNetwork();

  currentChainId = Number(network.chainId);

  if (networkText) {
    networkText.textContent =
      currentChainId === 1
        ? 'Ethereum Mainnet'
        : network.name || 'Other network';
  }

  return {
    provider,
    chainId: currentChainId
  };
}

async function refreshBalance() {
  if (!currentAccount || !activeProvider) return;

  try {
    const { provider, chainId } = await getWalletNetwork();

    if (chainId !== 1) {
      balanceDisplay.textContent =
        'ETH Balance: Switch to Ethereum Mainnet';
      return;
    }

    const balance = await provider.getBalance(currentAccount);

    balanceDisplay.textContent =
      'ETH Balance: ' +
      Number(formatEther(balance)).toFixed(6) +
      ' ETH';

  } catch (error) {
    console.error('Balance lookup failed:', error);
    balanceDisplay.textContent =
      'ETH Balance: Could not load';
  }
}

async function loadTransactions() {
  if (!currentAccount) return;

  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Checking wallet network...';

  try {
    const { chainId } = await getWalletNetwork();

    if (chainId !== 1) {
      transactionStatus.textContent =
        'Please switch your wallet to Ethereum Mainnet.';
      return;
    }

    transactionStatus.textContent =
      'Loading public transaction history...';

    transactionList.replaceChildren();

    const response = await fetch(
      '/api/transactions?address=' +
      encodeURIComponent(currentAccount)
    );

    const data = await response.json();

    if (!response.ok) {
      throw new Error(
        data.error || 'Transaction lookup failed'
      );
    }

    if (
      !Array.isArray(data.transactions) ||
      data.transactions.length === 0
    ) {
      transactionStatus.textContent =
        'No transactions found in the returned results.';
      return;
    }

    transactionStatus.textContent =
      'Recent public transactions: ' +
      data.transactions.length;

    data.transactions.forEach((tx) => {
      const item = document.createElement('div');
      item.className = 'transaction';

      const direction =
        tx.from?.toLowerCase() === currentAccount.toLowerCase()
          ? 'Sent'
          : 'Received';

      const heading = document.createElement('strong');
      heading.textContent =
        direction + ' · ' +
        (tx.asset || tx.category || 'Transfer');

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
          ? new Date(
              tx.metadata.blockTimestamp
            ).toLocaleString()
          : 'Not available');

      item.append(heading, amount, date);

      if (tx.hash) {
        const link = document.createElement('a');

        link.href =
          'https://etherscan.io/tx/' +
          encodeURIComponent(tx.hash);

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

loadTransactionsButton.addEventListener(
  'click',
  loadTransactions
);

/* Reown handles all wallet connections and account changes. */
appKit.subscribeAccount((account) => {
  if (connectionSource === 'trust-injected') return;

  if (account.isConnected && account.address) {
    const provider = appKit.getWalletProvider();

    if (provider) {
      listenToProvider(provider, 'reown');
      updateWallet(account.address, provider, 'reown');
    }
  } else {
    disconnectWallet();
  }
});

appKit.subscribeNetwork(() => {
  if (currentAccount) {
    refreshBalance();
  }
});

/* Restore an already-approved Trust Wallet browser session without prompting. */
async function restoreTrustWallet() {
  const provider = getTrustWalletProvider();
  if (!provider) return;

  try {
    const accounts = await provider.request({ method: 'eth_accounts' });
    listenToProvider(provider, 'trust-injected');
    if (accounts && accounts.length) {
      updateWallet(accounts[0], provider, 'trust-injected');
    }
  } catch (error) {
    console.error('Trust Wallet session restore failed:', error);
  }
}

restoreTrustWallet();

