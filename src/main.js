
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

const walletDetails = document.createElement('div');
walletDetails.style.marginTop = '12px';
walletDetails.style.color = '#35d49a';
walletStatus.after(walletDetails);

const balanceDisplay = document.createElement('p');
balanceDisplay.textContent = 'ETH Balance: Not connected';
walletDetails.after(balanceDisplay);

let currentAccount = null;

connectButton.addEventListener('click', () => {
  appKit.open();
});

async function refreshBalance() {
  if (!currentAccount) return;

  try {
    const walletProvider = appKit.getWalletProvider();

    if (!walletProvider) {
      balanceDisplay.textContent = 'ETH Balance: Provider unavailable';
      return;
    }

    const provider = new BrowserProvider(walletProvider);
    const network = await provider.getNetwork();

    if (network.chainId !== 1n) {
      balanceDisplay.textContent =
        'ETH Balance: Switch to Ethereum Mainnet';
      return;
    }

    const balance = await provider.getBalance(currentAccount);

    balanceDisplay.textContent =
      'ETH Balance: ' + Number(formatEther(balance)).toFixed(6) + ' ETH';
  } catch (error) {
    console.error('Balance lookup failed:', error);
    balanceDisplay.textContent = 'ETH Balance: Could not load';
  }
}

appKit.subscribeAccount((account) => {
  if (account.isConnected && account.address) {
    currentAccount = account.address;
    walletStatus.textContent = 'Wallet connected';
    walletDetails.textContent = 'Address: ' + account.address;
    walletCount.textContent = '1';
    refreshBalance();
  } else {
    currentAccount = null;
    walletStatus.textContent = 'No wallet connected';
    walletDetails.textContent = '';
    balanceDisplay.textContent = 'ETH Balance: Not connected';
    walletCount.textContent = '0';
  }
});

appKit.subscribeNetwork((network) => {
  if (networkText) {
    networkText.textContent =
      network.caipNetwork?.name || 'Network not detected';
  }

  refreshBalance();
});
