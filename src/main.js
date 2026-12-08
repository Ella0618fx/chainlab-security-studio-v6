import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { mainnet, sepolia } from '@reown/appkit/networks';
import { BrowserProvider, formatEther } from 'ethers';

const PROJECT_ID = '92e8114859c4f101af2b4d8f4a1fba84';
const REQUEST_TIMEOUT_MS = 20000;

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
const loadTransactionsButton = document.getElementById('loadTransactionsButton');
const transactionStatus = document.getElementById('transactionStatus');
const transactionList = document.getElementById('transactionList');

const walletDetails = document.createElement('div');
walletDetails.style.marginTop = '12px';
walletDetails.style.color = '#35d49a';
walletDetails.style.overflowWrap = 'anywhere';
walletStatus.after(walletDetails);

const balanceDisplay = document.createElement('p');
balanceDisplay.textContent = 'ETH Balance: Not connected';
walletDetails.after(balanceDisplay);

let currentAccount = null;
let currentChainId = null;
let activeProvider = null;
let connectionSource = null;
let connecting = false;
let transactionRequestRunning = false;
let balanceRequestId = 0;

const listeningProviders = new WeakSet();
const announcedProviders = new Map();

function setWalletStatus(message) {
  walletStatus.textContent = message;
}

function withTimeout(promise, label) {
  let timer;
  const timeout = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(label + ' timed out. Please reopen your wallet browser and try again.')), REQUEST_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

function providerName(provider, info) {
  const name = (info && info.name) || provider?.name || '';
  const rdns = (info && info.rdns) || '';
  const combined = (name + ' ' + rdns).toLowerCase();

  if (provider === window.trustwallet?.ethereum ||
      provider?.isTrust || provider?.isTrustWallet ||
      combined.includes('trust')) return 'Trust Wallet';

  if (provider?.isMetaMask || combined.includes('metamask')) return 'MetaMask';
  if (combined.includes('coinbase')) return 'Coinbase Wallet';
  return name || 'Injected wallet';
}

function getTrustWalletProvider() {
  const direct = window.trustwallet?.ethereum;
  if (direct && typeof direct.request === 'function') return direct;

  const ethereum = window.ethereum;
  if (ethereum && (ethereum.isTrust || ethereum.isTrustWallet) &&
      typeof ethereum.request === 'function') return ethereum;

  if (Array.isArray(ethereum?.providers)) {
    return ethereum.providers.find((item) =>
      item && typeof item.request === 'function' &&
      (item.isTrust || item.isTrustWallet)
    ) || null;
  }

  for (const item of announcedProviders.values()) {
    if (providerName(item.provider, item.info) === 'Trust Wallet') return item.provider;
  }
  return null;
}

/* EIP-6963 lets modern wallets announce themselves without overwriting
   another wallet's window.ethereum provider. */
window.addEventListener('eip6963:announceProvider', (event) => {
  const detail = event.detail;
  if (detail?.provider && typeof detail.provider.request === 'function') {
    const key = detail.info?.uuid || detail.info?.rdns || detail.info?.name;
    if (key) announcedProviders.set(key, detail);
  }
});

try {
  window.dispatchEvent(new Event('eip6963:requestProvider'));
} catch (error) {
  console.debug('EIP-6963 discovery is unavailable in this browser.');
}

function getInjectedProvider() {
  const trust = getTrustWalletProvider();
  if (trust) return trust;

  const ethereum = window.ethereum;
  if (ethereum && typeof ethereum.request === 'function' &&
      (ethereum.isMetaMask || ethereum.isTrust || ethereum.isTrustWallet)) {
    return ethereum;
  }

  if (Array.isArray(ethereum?.providers)) {
    const candidates = ethereum.providers.filter((item) =>
      item && typeof item.request === 'function'
    );
    if (candidates.length === 1) return candidates[0];
  }

  const announced = [...announcedProviders.values()];
  if (announced.length === 1) return announced[0].provider;

  if (!announced.length && ethereum && typeof ethereum.request === 'function') {
    return ethereum;
  }

  /* Multiple wallets: let Reown show its wallet picker rather than
     silently connecting to the wrong injected extension. */
  return null;
}

function updateNetworkLabel(chainId, name) {
  if (!networkText) return;

  if (chainId === 1) networkText.textContent = 'Ethereum Mainnet';
  else if (chainId === 11155111) networkText.textContent = 'Sepolia Testnet';
  else networkText.textContent = name || ('Chain ID ' + chainId);
}

function updateWallet(address, provider, source, label) {
  currentAccount = address;
  activeProvider = provider || null;
  connectionSource = source;
  currentChainId = null;

  setWalletStatus('Wallet connected' + (label ? ' · ' + label : ''));
  walletDetails.textContent = 'Public address: ' + address;
  walletCount.textContent = '1';
  loadTransactionsButton.disabled = false;
  transactionStatus.textContent = 'Connected. Ready to load public transaction history.';
  refreshBalance();
}

function disconnectWallet(message) {
  currentAccount = null;
  currentChainId = null;
  activeProvider = null;
  connectionSource = null;
  balanceRequestId++;

  setWalletStatus(message || 'No wallet connected');
  walletDetails.textContent = '';
  balanceDisplay.textContent = 'ETH Balance: Not connected';
  walletCount.textContent = '0';
  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Connect your wallet first.';
  transactionList.replaceChildren();
  if (networkText) networkText.textContent = 'Connect a wallet';
}

function listenToProvider(provider, source, label) {
  if (!provider || listeningProviders.has(provider)) return;
  listeningProviders.add(provider);

  provider.on?.('accountsChanged', (accounts) => {
    if (accounts && accounts.length) {
      updateWallet(accounts[0], provider, source, label);
    } else if (activeProvider === provider) {
      disconnectWallet('Wallet disconnected');
    }
  });

  provider.on?.('chainChanged', () => {
    refreshBalance();
  });

  provider.on?.('disconnect', () => {
    if (activeProvider === provider) disconnectWallet('Wallet disconnected');
  });
}

function explainConnectionError(error, walletLabel) {
  if (error?.code === 4001) {
    return 'Connection was declined in ' + walletLabel + '.';
  }
  if (error?.code === -32002) {
    return 'A connection request is already pending. Open your wallet and approve or cancel it.';
  }
  if (String(error?.message || '').toLowerCase().includes('timed out')) {
    return walletLabel + ' did not respond. Close and reopen its browser, then try again.';
  }
  return 'Could not connect to ' + walletLabel + '. Open the wallet app and try again.';
}

async function connectWallet() {
  if (connecting) return;
  connecting = true;
  connectButton.disabled = true;

  try {
    const provider = getInjectedProvider();

    if (provider) {
      const label = providerName(provider);
      setWalletStatus('Waiting for ' + label + ' approval...');

      const accounts = await withTimeout(
        provider.request({ method: 'eth_requestAccounts' }),
        label
      );

      if (!Array.isArray(accounts) || !accounts[0]) {
        setWalletStatus(label + ' did not return an account. Please try again.');
        return;
      }

      listenToProvider(provider, 'injected', label);
      updateWallet(accounts[0], provider, 'injected', label);
      return;
    }

    setWalletStatus('Opening secure wallet selection...');
    await appKit.open();
  } catch (error) {
    console.error('Wallet connection error:', error);
    const provider = getInjectedProvider();
    const label = provider ? providerName(provider) : 'wallet';
    setWalletStatus(explainConnectionError(error, label));
  } finally {
    connecting = false;
    connectButton.disabled = false;
  }
}

connectButton.addEventListener('click', connectWallet);

async function getWalletNetwork() {
  if (!activeProvider) throw new Error('Wallet provider is not available. Reconnect your wallet.');

  const provider = new BrowserProvider(activeProvider);
  const network = await provider.getNetwork();
  currentChainId = Number(network.chainId);
  updateNetworkLabel(currentChainId, network.name);

  return { provider, chainId: currentChainId, name: network.name };
}

async function refreshBalance() {
  if (!currentAccount || !activeProvider) return;
  const requestId = ++balanceRequestId;

  try {
    const result = await getWalletNetwork();
    if (requestId !== balanceRequestId || !currentAccount) return;

    if (result.chainId !== 1) {
      balanceDisplay.textContent = 'ETH Balance: Switch to Ethereum Mainnet for this balance lookup';
      return;
    }

    const balance = await result.provider.getBalance(currentAccount);
    if (requestId !== balanceRequestId || !currentAccount) return;

    balanceDisplay.textContent =
      'ETH Balance: ' + Number(formatEther(balance)).toFixed(6) + ' ETH';
  } catch (error) {
    console.error('Balance lookup failed:', error);
    if (requestId === balanceRequestId) {
      balanceDisplay.textContent = 'ETH Balance: Could not load. Check wallet connection.';
    }
  }
}

async function loadTransactions() {
  if (!currentAccount || transactionRequestRunning) return;

  transactionRequestRunning = true;
  loadTransactionsButton.disabled = true;
  transactionStatus.textContent = 'Checking wallet network...';
  transactionList.replaceChildren();

  try {
    const result = await getWalletNetwork();

    if (result.chainId !== 1) {
      transactionStatus.textContent = 'Please switch your wallet to Ethereum Mainnet to load this transaction history.';
      return;
    }

    transactionStatus.textContent = 'Loading public Ethereum transactions...';

    const response = await fetch(
      '/api/transactions?address=' + encodeURIComponent(currentAccount),
      { headers: { Accept: 'application/json' } }
    );

    let data;
    try {
      data = await response.json();
    } catch {
      throw new Error('The transaction service returned an unreadable response.');
    }

    if (!response.ok) {
      throw new Error(data?.error || 'Transaction lookup failed.');
    }

    const transactions = Array.isArray(data.transactions) ? data.transactions : [];
    if (!transactions.length) {
      transactionStatus.textContent = 'No transactions were found in the returned results.';
      return;
    }

    transactionStatus.textContent = 'Recent public transactions: ' + transactions.length;

    transactions.forEach((tx) => {
      const item = document.createElement('div');
      item.className = 'transaction';

      const isSent = tx.from?.toLowerCase() === currentAccount.toLowerCase();
      const heading = document.createElement('strong');
      heading.textContent = (isSent ? 'Sent' : 'Received') + ' · ' +
        (tx.asset || tx.category || 'Transfer');

      const amount = document.createElement('p');
      amount.textContent = 'Amount: ' +
        (tx.value === null || tx.value === undefined ? 'Not available' : String(tx.value));

      const date = document.createElement('p');
      date.textContent = 'Date: ' + (
        tx.metadata?.blockTimestamp
          ? new Date(tx.metadata.blockTimestamp).toLocaleString()
          : 'Not available'
      );

      item.append(heading, amount, date);

      if (typeof tx.hash === 'string' && /^0x[a-fA-F0-9]{64}$/.test(tx.hash)) {
        const link = document.createElement('a');
        link.href = 'https://etherscan.io/tx/' + tx.hash;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = 'View transaction on Etherscan';
        item.appendChild(link);
      }

      transactionList.appendChild(item);
    });
  } catch (error) {
    console.error('Transaction history error:', error);
    transactionStatus.textContent = error.message || 'Could not load transactions. Please try again.';
  } finally {
    transactionRequestRunning = false;
    loadTransactionsButton.disabled = !currentAccount;
  }
}

loadTransactionsButton.addEventListener('click', loadTransactions);

/* Reown provides WalletConnect and the wallet picker when no single
   injected wallet is safely identifiable. */
appKit.subscribeAccount((account) => {
  if (connectionSource === 'injected') return;

  if (account?.isConnected && account.address) {
    const provider = appKit.getWalletProvider();
    if (provider) {
      listenToProvider(provider, 'reown', 'WalletConnect');
      updateWallet(account.address, provider, 'reown', 'WalletConnect');
    } else {
      setWalletStatus('Wallet connected. Waiting for wallet provider...');
      walletDetails.textContent = 'Public address: ' + account.address;
      walletCount.textContent = '1';
    }
  } else if (connectionSource === 'reown') {
    disconnectWallet();
  }
});

appKit.subscribeNetwork(() => {
  if (currentAccount) refreshBalance();
});

/* Restore only an existing permission. This never opens an approval prompt. */
async function restoreExistingWallet() {
  const provider = getInjectedProvider();
  if (!provider) return;

  try {
    const accounts = await withTimeout(
      provider.request({ method: 'eth_accounts' }),
      'Wallet session restore'
    );

    if (Array.isArray(accounts) && accounts[0]) {
      const label = providerName(provider);
      listenToProvider(provider, 'injected', label);
      updateWallet(accounts[0], provider, 'injected', label);
    }
  } catch (error) {
    console.debug('Existing wallet session was not restored:', error);
  }
}

restoreExistingWallet();
