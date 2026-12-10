import { createPublicClient } from 'viem'
import { activeChain } from '@/constants/web3/chain'
import { transports } from '@/lib/wagmi'

export const createV2RecordsClient = () => {
  return createPublicClient({ chain: activeChain, transport: transports[activeChain.id] })
}
