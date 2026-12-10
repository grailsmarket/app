import {
  rabbyWallet,
  rainbowWallet,
  coinbaseWallet,
  injectedWallet,
  metaMaskWallet,
  walletConnectWallet,
  safeWallet,
} from '@rainbow-me/rainbowkit/wallets'
import { mainnet, optimism, base, sepolia } from 'wagmi/chains'
import { type Chain, connectorsForWallets } from '@rainbow-me/rainbowkit'
import { createStorage, cookieStorage, createConfig } from 'wagmi'
import { APP_DESCRIPTION, APP_ICON, APP_NAME, APP_URL } from '@/constants'
import { activeChain } from '@/constants/web3/chain'
import { safe } from 'wagmi/connectors'
import { transports } from './transports'

export { transports }

coinbaseWallet.preference = 'all'
// Define the connectors for the app
// Purposely using only these for now because of a localStorage error with the Coinbase Wallet connector
const connectors = connectorsForWallets(
  [
    {
      groupName: 'Recommended',
      wallets: [coinbaseWallet, injectedWallet],
    },
    {
      groupName: 'Popular',
      wallets: [rainbowWallet, metaMaskWallet, walletConnectWallet],
    },
    {
      groupName: 'Other',
      wallets: [rabbyWallet, safeWallet],
    },
  ],
  {
    appName: APP_NAME,
    projectId:
      process.env.WALLET_CONNECT_PROJECT_ID ||
      process.env.NEXT_PUBLIC_WALLET_CONNECT_PROJECT_ID ||
      'd4f234136ca6a7efeed7abf93474125b',
    appDescription: APP_DESCRIPTION,
    appUrl: APP_URL,
    appIcon: APP_ICON,
  }
)

export type ChainWithDetails = Chain & {
  iconBackground?: string
  iconUrl?: string
  custom: {
    chainDetail?: string
    gasFeeDetail?: string
  }
}

const sepoliaChain: ChainWithDetails = {
  ...sepolia,
  iconBackground: 'bg-zinc-300',
  iconUrl: '/chains/ethereum.svg',
  custom: {
    chainDetail: 'Testnet',
    gasFeeDetail: 'Test ETH',
  },
}

// Define the chains for rainbow/wagmi and their respective icons
// These are the current supported chains for this app
// `chainDetail` and `gasFeeDetail` are custom fields to be used in the ChainList component
// The ENS chain (NEXT_PUBLIC_CHAIN_ID) comes first so it's wagmi's default chain; Sepolia is only
// included when it's the ENS chain.
const supportedChains: ChainWithDetails[] = [
  {
    ...mainnet,
    iconBackground: 'bg-zinc-300',
    iconUrl: '/chains/ethereum.svg',
    custom: {
      chainDetail: '',
      gasFeeDetail: 'High gas fees',
    },
    blockExplorers: {
      default: {
        name: 'Blockscout',
        url: 'https://explorer.base.org',
      },
      blockscout: {
        name: 'Blockscout',
        url: 'https://eth.blockscout.com/',
      },
    },
  },
  ...(process.env.NEXT_PUBLIC_CHAIN_ID === String(sepolia.id)
    ? [
        {
          ...sepolia,
          iconBackground: 'bg-zinc-300',
          iconUrl: '/chains/ethereum.svg',
          custom: {
            chainDetail: 'Testnet',
            gasFeeDetail: '',
          },
        },
      ]
    : []),
  {
    ...base,
    iconUrl: '/chains/base.svg',
    custom: {
      chainDetail: 'Ethereum L2',
      gasFeeDetail: 'Super Low gas fees',
    },
    blockExplorers: {
      default: {
        name: 'Blockscout',
        url: 'https://explorer.base.org',
      },
      blockscout: {
        name: 'Blockscout',
        url: 'https://base.blockscout.com/',
      },
    },
  },
  {
    ...optimism,
    iconUrl: '/chains/optimism.svg',
    custom: {
      chainDetail: 'Ethereum L2',
      gasFeeDetail: 'Low gas fees',
    },
    blockExplorers: {
      default: {
        name: 'Blockscout',
        url: 'https://explorer.optimism.io',
      },
      blockscout: {
        name: 'Blockscout',
        url: 'https://optimistic.blockscout.com/',
      },
    },
  },
]

export const chains = (activeChain.id === sepolia.id ? [sepoliaChain, ...supportedChains] : supportedChains) as [
  ChainWithDetails,
  ...ChainWithDetails[],
]

const config = createConfig({
  ssr: true,
  connectors: [...connectors, safe()],
  chains,
  storage: createStorage({
    storage: cookieStorage,
  }),
  transports,
})

export default config
