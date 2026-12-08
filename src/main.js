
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

// Add a dedicated Trust Wallet app handoff without changing MetaMask/Reown.
const trustWalletButton = document.createElement('button');
trustWalletButton.type = 'button';
trustWalletButton.textContent = 'Open in Trust Wallet';
trustWalletButton.style.cssText = 'display:block;width:100%;margin-top:10px;padding:12px 16px;border:1px solid #568cff;border-radius:10px;background:transparent;color:inherit;font:inherit;font-weight:600;cursor:pointer;';
connectButton.insertAdjacentElement('afterend', trustWalletButton);

trustWalletButton.addEventListener('click', () => {
  const destination = encodeURIComponent(window.location.href);
  const trustWalletDeepLink =
    'https://link.trustwallet.com/open_url?coin_id=60&url=' + destination;
  window.location.assign(trustWalletDeepLink);
});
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

/* Detect Trust Wallet's injected EVM provider. */
function getTrustWalletProvider() {
  const trustProvider = window.trustwallet?.ethereum;

  if (trustProvider && typeof trustProvider.request === 'function') {
    return trustProvider;
  }

  const ethereum = window.ethereum;

  if (!ethereum) return null;

  if (ethereum.isTrust || ethereum.isTrustWallet) {
    return ethereum;
  }

  if (Array.isArray(ethereum.providers)) {
    const provider = ethereum.providers.find(
      (item) => item.isTrust || item.isTrustWallet
    );

    if (provider) return provider;
  }

  return null;
}

/* Detect any injected EVM wallet, including MetaMask. */
function getInjectedProvider() {
  return getTrustWalletProvider() || window.ethereum || null;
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
function listenToProvider(provider) {
  if (!provider || listeningProviders.has(provider)) return;

  listeningProviders.add(provider);

  provider.on?.('accountsChanged', (accounts) => {
    if (accounts && accounts.length) {
      updateWallet(accounts[0], provider, 'injected');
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

async function connectInjectedWallet() {
  const provider = getInjectedProvider();

  if (!provider) return false;

  try {
    walletStatus.textContent = 'Connecting wallet...';

    const accounts = await provider.request({
      method: 'eth_requestAccounts'
    });

    if (!accounts || !accounts.length) {
      walletStatus.textContent = 'No wallet account was returned.';
      return true;
    }

    listenToProvider(provider);
    updateWallet(accounts[0], provider, 'injected');

    return true;

  } catch (error) {
    console.error('Injected wallet connection failed:', error);
    walletStatus.textContent =
      'Wallet connection was not completed. Please try again.';
    return true;
  }
}

/* Connect using the injected wallet first, then Reown if none exists. */
connectButton.addEventListener('click', async () => {
  connectButton.disabled = true;

  try {
    const connected = await connectInjectedWallet();

    if (!connected) {
      walletStatus.textContent = 'Opening wallet selection...';
      appKit.open();
    }
  } finally {
    connectButton.disabled = false;
  }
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

/* Restore an already-approved injected wallet without prompting. */
async function restoreInjectedWallet() {
  const provider = getInjectedProvider();

  if (!provider) return;

  try {
    const accounts = await provider.request({
      method: 'eth_accounts'
    });

    listenToProvider(provider);

    if (accounts && accounts.length) {
      updateWallet(accounts[0], provider, 'injected');
    }

  } catch (error) {
    console.error('Wallet restoration failed:', error);
  }
}

/* Reown handles wallets connected through its own selector. */
appKit.subscribeAccount((account) => {
  if (connectionSource === 'injected') return;

  if (account.isConnected && account.address) {
    const provider = appKit.getWalletProvider();

    if (provider) {
      updateWallet(
        account.address,
        provider,
        'reown'
      );
    }
  } else if (connectionSource === 'reown') {
    disconnectWallet();
  }
});

appKit.subscribeNetwork(() => {
  if (currentAccount) {
    refreshBalance();
  }
});

restoreInjectedWallet();
