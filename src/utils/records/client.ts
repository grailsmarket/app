import { createPublicClient } from 'viem'
import { activeChain } from '@/constants/web3/chain'
import { transports } from '@/lib/transports'

export const createV2RecordsClient = () => {
  return createPublicClient({ chain: activeChain, transport: transports[activeChain.id] })
}
