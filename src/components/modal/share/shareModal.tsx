'use client'

import React, { useCallback, useEffect, useState } from 'react'
import Image from 'next/image'
import PrimaryButton from '@/components/ui/buttons/primary'
import SecondaryButton from '@/components/ui/buttons/secondary'
import { DomainListingType, DomainOfferType } from '@/types/domains'
import { LoadingCell } from 'ethereum-identity-kit'
import CopyIcon from 'public/icons/copy.svg'
import CheckIcon from 'public/icons/check.svg'
import DownloadIcon from 'public/icons/download.svg'
import ShareIcon from 'public/icons/share-white.svg'
import { TOKENS } from '@/constants/web3/tokens'
import { formatPrice } from '@/utils/formatPrice'
import { parseCookie } from '@/api/authFetch/utils/parseCookie'

type ShareModalStatus = 'loading' | 'ready' | 'error'

interface ShareModalProps {
  onClose: () => void
  type: 'listing' | 'offer' | 'google-analytics' | 'valuation' | null
  listing: DomainListingType | null
  offer: DomainOfferType | null
  domainName: string | null
  tokenId?: string | null
  ownerAddress: string | null
  categories: string[] | null
}

const ShareModal: React.FC<ShareModalProps> = ({
  onClose,
  type,
  listing,
  offer,
  domainName,
  tokenId,
  ownerAddress,
  categories,
}) => {
  const [status, setStatus] = useState<ShareModalStatus>('loading')
  const [imageUrl, setImageUrl] = useState<string | null>(null)
  const [apiEndpoint, setApiEndpoint] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [isCopied, setIsCopied] = useState(false)
  const [canNativeShare, setCanNativeShare] = useState(false)

  const fetchImage = useCallback(async () => {
    if (!domainName) {
      setError('Missing domain information')
      setStatus('error')
      return
    }

    try {
      setStatus('loading')

      let endpoint: string
      if (type === 'listing' && listing) {
        const params = new URLSearchParams({
          name: domainName,
          listing_id: listing.id.toString(),
        })
        endpoint = `/api/og/listing?${params.toString()}`
      } else if (type === 'offer' && offer) {
        const params = new URLSearchParams({
          name: domainName,
          offer_id: offer.id.toString(),
          ...(ownerAddress && { owner: ownerAddress }),
          ...(categories && { categories: categories.join(',') }),
        })
        endpoint = `/api/og/offer?${params.toString()}`
      } else if (type === 'google-analytics') {
        const params = new URLSearchParams({
          name: domainName,
          ...(tokenId && { tokenId }),
          ...(ownerAddress && { owner: ownerAddress }),
          ...(categories && { categories: categories.join(',') }),
        })
        endpoint = `/api/og/google-analytics?${params.toString()}`
      } else if (type === 'valuation') {
        const params = new URLSearchParams({ name: domainName })
        endpoint = `/api/og/valuation?${params.toString()}`
      } else {
        throw new Error('Invalid type or missing data')
      }

      setApiEndpoint(endpoint)
      const cookies = type === 'offer' ? document.cookie : ''
      const token = cookies ? parseCookie(cookies).token : undefined
      const response = await fetch(endpoint, {
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      })

      if (!response.ok) {
        throw new Error('Failed to generate image')
      }

      const blob = await response.blob()
      const url = URL.createObjectURL(blob)
      setImageUrl(url)
      setStatus('ready')
    } catch (err) {
      setError((err as Error).message)
      setStatus('error')
    }
  }, [type, listing, offer, domainName, tokenId, ownerAddress, categories])

  useEffect(() => {
    fetchImage()

    // Check if native share with files is supported
    if ('share' in navigator && 'canShare' in navigator) {
      const testFile = new File([''], 'test.png', { type: 'image/png' })
      setCanNativeShare(navigator.canShare({ files: [testFile] }))
    }

    return () => {
      if (imageUrl) {
        URL.revokeObjectURL(imageUrl)
      }
    }
  }, [])

  const handleDownload = async () => {
    if (!imageUrl || !domainName) return

    const filename = `${domainName.replace('.eth', '')}-${type}.png`

    // Check if on mobile
    const isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent)

    if (isMobile) {
      // On mobile, open image in new tab so user can long-press to save
      window.open(imageUrl, '_blank')
    } else {
      const a = document.createElement('a')
      a.href = imageUrl
      a.download = filename
      document.body.appendChild(a)
      a.click()
      document.body.removeChild(a)
    }
  }

  const handleCopy = async () => {
    if (!imageUrl || !apiEndpoint) return

    const fullUrl = `https://grails.app${apiEndpoint}`
    const shareText = `Check out my name on @grailsmarket https://grails.app/${domainName}`
    const isMobileOrTablet = /iPhone|iPad|iPod|Android|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)

    const copyUrl = async () => {
      try {
        await navigator.clipboard.writeText(`${shareText}\n\n${fullUrl}`)
        setIsCopied(true)
        setTimeout(() => setIsCopied(false), 2000)
      } catch {
        // Last resort fallback for older browsers
        const textArea = document.createElement('textarea')
        textArea.value = `${shareText}\n\n${fullUrl}`
        textArea.style.position = 'fixed'
        textArea.style.opacity = '0'
        document.body.appendChild(textArea)
        textArea.select()
        document.execCommand('copy')
        document.body.removeChild(textArea)
        setIsCopied(true)
        setTimeout(() => setIsCopied(false), 2000)
      }
    }

    // On mobile/tablet, directly copy URL (image clipboard doesn't work reliably)
    if (isMobileOrTablet) {
      await copyUrl()
      return
    }

    try {
      // Desktop: try to copy the image first
      if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') {
        await copyUrl()
        return
      }

      const response = await fetch(imageUrl)
      const blob = await response.blob()
      const textBlob = new Blob([shareText], { type: 'text/plain' })
      await navigator.clipboard.write([
        new ClipboardItem({
          'text/plain': textBlob,
          'image/png': blob,
        }),
      ])
      console.log('Copied to clipboard')
      setIsCopied(true)
      setTimeout(() => setIsCopied(false), 2000)
    } catch (err) {
      // Fallback: copy the image URL instead
      console.error('Failed to copy image:', err)
      await copyUrl()
    }
  }

  const handleShare = async () => {
    if (!imageUrl || !domainName) return

    try {
      const response = await fetch(imageUrl)
      const blob = await response.blob()
      const filename = `${domainName.replace('.eth', '')}-${type}.png`
      const file = new File([blob], filename, { type: 'image/png' })
      let title = ''

      if (type === 'listing' && listing) {
        const asset = TOKENS[listing.currency_address as keyof typeof TOKENS]
        title = `${domainName} listed for ${formatPrice(listing.price, asset)} ${asset} on ${listing.source[0].toUpperCase() + listing.source.slice(1)}`
      } else if (type === 'offer' && offer) {
        const asset = TOKENS[offer.currency_address as keyof typeof TOKENS]
        title = `Offer on ${domainName} for ${formatPrice(offer.offer_amount_wei, asset)} ${asset} on ${offer.source[0].toUpperCase() + offer.source.slice(1)}`
      } else if (type === 'google-analytics') {
        title = `Google Metrics for ${domainName}`
      } else if (type === 'valuation') {
        title = `Valuation for ${domainName}`
      }

      await navigator.share({
        files: [file],
        title,
      })
    } catch (err) {
      // User cancelled or share failed - silently ignore
      console.error('Failed to share:', err)
    }
  }

  if (!type) return null

  return (
    <div
      onClick={(e) => {
        e.stopPropagation()
        e.preventDefault()
        onClose()
      }}
      className='fixed inset-0 z-50 flex h-dvh w-screen items-end justify-end bg-black/40 backdrop-blur-sm md:items-center md:justify-center md:p-4'
    >
      <div
        onClick={(e) => {
          e.stopPropagation()
        }}
        className='border-tertiary bg-background p-lg sm:p-xl relative mx-auto flex max-h-[calc(100dvh-80px)] w-full flex-col items-center gap-2 overflow-y-auto border-t transition-all duration-300 sm:gap-2 md:w-fit md:justify-center md:rounded-md md:border-2 starting:translate-y-full md:starting:translate-y-0'
      >
        <div className='flex w-full flex-col items-center gap-2 sm:w-110'>
          <h2 className='font-sedan-sc mb-2 text-3xl'>
            Share{' '}
            {type === 'listing'
              ? 'Listing'
              : type === 'offer'
                ? 'Offer'
                : type === 'valuation'
                  ? 'Valuation'
                  : 'Google Metrics'}
          </h2>

          <div
            className={`border-tertiary relative flex w-full items-center justify-center overflow-hidden rounded-lg border-2 ${
              type === 'valuation' ? 'aspect-1200/1350' : 'aspect-1600/836'
            }`}
          >
            {status === 'loading' && <LoadingCell height='100%' width='100%' />}
            {status === 'error' && (
              <div className='flex flex-col items-center gap-2 p-4'>
                <p className='text-red-400'>Failed to generate image</p>
                <p className='text-neutral text-sm'>{error}</p>
                <SecondaryButton onClick={fetchImage}>Retry</SecondaryButton>
              </div>
            )}
            {status === 'ready' && imageUrl && (
              <Image
                src={imageUrl}
                alt={`${domainName} ${type}`}
                width={type === 'valuation' ? 1200 : 1600}
                height={type === 'valuation' ? 1350 : 836}
                className='h-full w-full object-contain'
              />
            )}
          </div>

          <div className='flex w-full flex-row gap-2'>
            <PrimaryButton
              onClick={handleDownload}
              disabled={status !== 'ready'}
              className='flex flex-1 items-center justify-center gap-1.5'
            >
              <Image src={DownloadIcon} alt='Download' className='h-4 w-4' />
              <p>Download</p>
            </PrimaryButton>
            <SecondaryButton onClick={handleCopy} disabled={status !== 'ready'} className='flex-1'>
              <div className='flex items-center justify-center gap-2'>
                <Image src={isCopied ? CheckIcon : CopyIcon} alt='Copy' className='h-4 w-4' />
                {isCopied ? 'Copied!' : 'Copy'}
              </div>
            </SecondaryButton>
            {canNativeShare && (
              <SecondaryButton
                onClick={handleShare}
                disabled={status !== 'ready'}
                className='flex min-h-9 min-w-9 items-center justify-center p-0! md:min-h-10! md:min-w-10!'
              >
                <Image src={ShareIcon} alt='Share' className='h-5 w-5' />
              </SecondaryButton>
            )}
          </div>

          <SecondaryButton onClick={onClose} className='w-full'>
            Close
          </SecondaryButton>
        </div>
      </div>
    </div>
  )
}

export default ShareModal
