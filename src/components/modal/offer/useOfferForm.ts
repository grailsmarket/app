import { useState } from 'react'
import { useAccount, useBalance } from 'wagmi'
import { parseUnits } from 'viem'
import { WEEK_IN_SECONDS } from '@/constants/time'
import { activeChain } from '@/constants/web3/chain'
import { WETH_ADDRESS, USDC_ADDRESS, TOKEN_DECIMALS } from '@/constants/web3/tokens'
import useMaliciousApprovals from '@/hooks/useMaliciousApprovals'
import type { MarketplaceType } from '@/lib/seaport/seaportClient'
import type { CompromisedInfoType } from '@/types/domains'
import { isBlockedByCompromise } from '@/utils/compromised'

const useOfferForm = (compromised?: CompromisedInfoType | null) => {
  const { address } = useAccount()
  const approvalCheck = useMaliciousApprovals()
  const isCompromiseBlocked = isBlockedByCompromise(compromised, address)

  const [openedAt] = useState(() => Math.floor(Date.now() / 1000))
  const [expiryDate, setExpiryDate] = useState(openedAt + WEEK_IN_SECONDS)
  const [showDatePicker, setShowDatePicker] = useState(false)
  const [selectedMarketplace, setSelectedMarketplace] = useState<MarketplaceType[]>(['grails'])
  const [currency, setCurrency] = useState<'WETH' | 'USDC'>('WETH')
  const [price, setPrice] = useState<number | ''>('')
  const [isPrivate, setIsPrivate] = useState(false)

  const selectExpiryDate = (timestamp: number) => {
    setExpiryDate(timestamp)
    setShowDatePicker(timestamp === 0)
  }

  // A private offer is Grails only: posting it to OpenSea as well would publish the same offer there.
  // Selecting OpenSea (or deselecting Grails) turns private off; turning private on deselects OpenSea.
  const toggleMarketplace = (marketplace: MarketplaceType) => {
    if (selectedMarketplace.includes(marketplace)) {
      setSelectedMarketplace(selectedMarketplace.filter((selected) => selected !== marketplace))
      if (marketplace === 'grails') setIsPrivate(false)
    } else {
      setSelectedMarketplace([...selectedMarketplace, marketplace])
      if (marketplace === 'opensea') setIsPrivate(false)
    }
  }

  const togglePrivate = (checked: boolean) => {
    setIsPrivate(checked)
    if (checked) setSelectedMarketplace(['grails'])
  }

  const { data: wethBalance } = useBalance({
    address,
    token: WETH_ADDRESS as `0x${string}`,
    chainId: activeChain.id,
  })

  const { data: usdcBalance } = useBalance({
    address,
    token: USDC_ADDRESS as `0x${string}`,
    chainId: activeChain.id,
  })

  const selectedBalance = currency === 'WETH' ? wethBalance : usdcBalance
  const decimals = TOKEN_DECIMALS[currency]
  const hasSufficientBalance =
    !price || (!!selectedBalance && selectedBalance.value >= parseUnits(price.toString(), decimals))
  const currentBalanceFormatted = selectedBalance ? (Number(selectedBalance.value) / 10 ** decimals).toFixed(6) : '0'

  return {
    approvalCheck,
    isCompromiseBlocked,
    openedAt,
    expiryDate,
    selectExpiryDate,
    showDatePicker,
    closeDatePicker: () => setShowDatePicker(false),
    selectedMarketplace,
    toggleMarketplace,
    isPrivate,
    togglePrivate,
    currency,
    setCurrency,
    price,
    setPrice,
    hasSufficientBalance,
    currentBalanceFormatted,
  }
}

export default useOfferForm
