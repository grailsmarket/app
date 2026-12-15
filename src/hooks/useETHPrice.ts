import { useQuery } from '@tanstack/react-query'
import { getEtherPrice } from '@/utils/web3/getEtherPrice'
import { ONE_MINUTE } from '@/constants/time'

const useETHPrice = () => {
  const { data: ethPrice, isLoading } = useQuery({
    queryKey: ['ethPrice'],
    queryFn: () => getEtherPrice(true),
    refetchInterval: ONE_MINUTE * 1000,
  })

  return {
    isLoading,
    ethPrice: ethPrice || 2200,
    // false while loading or after a failed request, when ethPrice is the 2200 fallback
    hasLivePrice: !!ethPrice,
  }
}

export default useETHPrice
