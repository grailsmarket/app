import { http, fallback } from 'viem'
import { mainnet, optimism, base, sepolia } from 'viem/chains'

// Kept separate from ./wagmi (which pulls in RainbowKit + wallet connectors) so server code
// like API routes can share the same RPC order without loading the wallet stack.

// Optional custom mainnet RPC; when set it's tried first, ahead of Alchemy
// const mainnetRpcUrl = process.env.NEXT_PUBLIC_MAINNET_RPC_URL

export const transports = {
  [sepolia.id]: fallback([
    http(`https://eth-sepolia.g.alchemy.com/v2/${process.env.NEXT_PUBLIC_SEPOLIA_ALCHEMY_ID}`, {
      batch: true,
    }),
    http('https://sepolia.gateway.tenderly.co', {
      batch: true,
    }),
  ]),
  [mainnet.id]: fallback([
    // ...(mainnetRpcUrl ? [http(mainnetRpcUrl, { batch: true })] : []),
    http(`https://eth-mainnet.g.alchemy.com/v2/${process.env.NEXT_PUBLIC_MAINNET_ALCHEMY_ID}`, {
      batch: true,
    }),
    http(`https://smart-cosmological-telescope.quiknode.pro/${process.env.NEXT_PUBLIC_QUICKNODE_ID}`, {
      batch: true,
    }),
    http('https://eth.llamarpc.com', {
      batch: true,
    }),
  ]),
  [optimism.id]: fallback([
    http(`https://opt-mainnet.g.alchemy.com/v2/${process.env.NEXT_PUBLIC_OPTIMISM_ALCHEMY_ID}`, {
      batch: true,
    }),
    http(`https://smart-cosmological-telescope.optimism.quiknode.pro/${process.env.NEXT_PUBLIC_QUICKNODE_ID}`, {
      batch: true,
    }),
    http(`https://mainnet.optimism.io`, {
      batch: true,
    }),
  ]),
  [base.id]: fallback([
    http(`https://base-mainnet.g.alchemy.com/v2/${process.env.NEXT_PUBLIC_BASE_ALCHEMY_ID}`, {
      batch: true,
    }),
    http(`https://smart-cosmological-telescope.base-mainnet.quiknode.pro/${process.env.NEXT_PUBLIC_QUICKNODE_ID}`, {
      batch: true,
    }),
    http('https://mainnet.base.org/', { batch: true }),
  ]),
}
