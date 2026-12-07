
import { createAppKit } from '@reown/appkit';
import { EthersAdapter } from '@reown/appkit-adapter-ethers';
import { mainnet, sepolia } from '@reown/appkit/networks';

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

const walletDetails = document.createElement('div');
walletDetails.style.marginTop = '12px';
walletDetails.style.color = '#35d49a';
walletStatus.after(walletDetails);

connectButton.addEventListener('click', () => {
  appKit.open();
});

appKit.subscribeAccount((account) => {
  if (account.isConnected && account.address) {
    walletStatus.textContent = 'Wallet connected';
    walletDetails.textContent =
      'Address: ' + account.address;
    document.getElementById('walletCount').textContent = '1';
  } else {
    walletStatus.textContent = 'No wallet connected';
    walletDetails.textContent = '';
    document.getElementById('walletCount').textContent = '0';
  }
});

appKit.subscribeNetwork((network) => {
  const networkCard = document.querySelector('.grid .card:nth-child(2) p');
  if (networkCard) {
    networkCard.textContent =
      network.caipNetwork?.name || 'Network not detected';
  }
});
