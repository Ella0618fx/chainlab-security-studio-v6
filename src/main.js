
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

function updateWallet(address, provider) {
  currentAccount = address;
  activeProvider = provider;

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

  walletStatus.textContent = 'No wallet connected';
  walletDetails.textContent = '';
  balanceDisplay.textContent = 'ETH Balance: Not connected';
  walletCount.textContent = '0';

  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Connect your wallet first.';
  transactionList.replaceChildren();
}

async function connectInjectedWallet() {
  const ethereum = window.ethereum;

  if (!ethereum) return false;

  try {
    const accounts = await ethereum.request({
      method: 'eth_requestAccounts'
    });

    if (!accounts || !accounts.length) return false;

    updateWallet(accounts[0], ethereum);

    ethereum.on?.('accountsChanged', (newAccounts) => {
      if (newAccounts && newAccounts.length) {
        updateWallet(newAccounts[0], ethereum);
      } else {
        disconnectWallet();
      }
    });

    ethereum.on?.('chainChanged', () => {
      refreshBalance();
    });

    return true;
  } catch (error) {
    console.error('Injected wallet connection failed:', error);
    return false;
  }
}

connectButton.addEventListener('click', async () => {
  if (window.ethereum) {
    const connected = await connectInjectedWallet();

    if (connected) return;
  }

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

  return { provider, chainId: currentChainId };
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
      throw new Error(data.error || 'Transaction lookup failed');
    }

    if (!Array.isArray(data.transactions) ||
        data.transactions.length === 0) {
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
          ? new Date(tx.metadata.blockTimestamp).toLocaleString()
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

// Restore an existing approved injected-wallet connection.
// This checks permission without requesting a new connection.
async function restoreInjectedWallet() {
  if (!window.ethereum) return;

  try {
    const accounts = await window.ethereum.request({
      method: 'eth_accounts'
    });

    if (accounts && accounts.length) {
      updateWallet(accounts[0], window.ethereum);

      window.ethereum.on?.('accountsChanged', (newAccounts) => {
        if (newAccounts && newAccounts.length) {
          updateWallet(newAccounts[0], window.ethereum);
        } else {
          disconnectWallet();
        }
      });

      window.ethereum.on?.('chainChanged', () => {
        refreshBalance();
      });
    }
  } catch (error) {
    console.error('Wallet restoration failed:', error);
  }
}

// Reown handles wallets connected through its own selector.
appKit.subscribeAccount((account) => {
  if (window.ethereum && activeProvider === window.ethereum) {
    return;
  }

  if (account.isConnected && account.address) {
    const provider = appKit.getWalletProvider();

    if (provider) {
      updateWallet(account.address, provider);
    }
  } else if (!window.ethereum) {
    disconnectWallet();
  }
});

appKit.subscribeNetwork(() => {
  if (currentAccount) {
    refreshBalance();
  }
});

restoreInjectedWallet();
