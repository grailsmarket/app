import { fetchNameDetails } from '@/api/name/details'
import { fetchNameMetadata, formatNameMetadata } from '@/api/name/metadata'
import { fetchNameOffers } from '@/api/name/offers'
import { fetchNameRoles } from '@/api/name/roles'
import { ONE_MINUTE } from '@/constants/time'
import { useAppDispatch } from '@/state/hooks'
import {
  setEditRecordsModalMetadata,
  setEditRecordsModalName,
  setEditRecordsModalVersion,
  setEditRecordsModalOpen,
  setEditRecordsModalStartWithMigration,
} from '@/state/reducers/modals/editRecordsModal'
import { useQuery } from '@tanstack/react-query'
import { useUserContext } from '@/context/user'

const HYDRATED_STALE_TIME = 3 * ONE_MINUTE * 1000

export const useName = (name: string) => {
  // Private offers are returned only to their buyer and the name owner, so the signed-in
  // address is part of the offers query key: signing in or out refetches them
  const { userAddress, authStatus } = useUserContext()
  const offersViewer = authStatus === 'authenticated' ? userAddress : null

  const { data: nameDetails, isLoading: nameDetailsIsLoading } = useQuery({
    queryKey: ['name', 'details', name],
    queryFn: async () => {
      const details = await fetchNameDetails(name)
      return details
    },
    enabled: !!name,
    staleTime: HYDRATED_STALE_TIME,
    refetchOnWindowFocus: true,
    refetchInterval: 1000 * 60 * 5, // 5 minutes
  })

  const { data: nameOffers, isLoading: nameOffersIsLoading } = useQuery({
    queryKey: ['name', 'offers', name, offersViewer],
    queryFn: async () => {
      const offers = await fetchNameOffers({ name, viewer: offersViewer })
      return offers
    },
    enabled: !!name,
    staleTime: HYDRATED_STALE_TIME,
    refetchOnWindowFocus: true,
  })

  const { data: metadata, isLoading: isMetadataLoading } = useQuery({
    queryKey: ['name', 'metadata', name],
    queryFn: async () => {
      const result = await fetchNameMetadata(name)
      return formatNameMetadata(result)
    },
    enabled: !!name,
    staleTime: HYDRATED_STALE_TIME,
  })

  const { data: roles, isLoading: isRolesLoading } = useQuery({
    queryKey: ['name', 'roles', name],
    queryFn: async () => {
      const details = await fetchNameRoles(name)
      return details
    },
    enabled: !!name,
    staleTime: HYDRATED_STALE_TIME,
  })

  const dispatch = useAppDispatch()
  // V1 editing snapshots these records, including when returning from the migration review.
  const isRecordEditorReady = nameDetails?.version === 2 || metadata !== undefined
  const openRecordEditor = (startWithMigration = false) => {
    if (!isRecordEditorReady) return

    const metadataRecord = (metadata ?? []).reduce(
      (acc, row) => {
        acc[row.label] = row.value
        return acc
      },
      {} as Record<string, string>
    )
    dispatch(setEditRecordsModalName(name))
    dispatch(setEditRecordsModalVersion(nameDetails?.version ?? null))
    dispatch(setEditRecordsModalMetadata(metadataRecord))
    dispatch(setEditRecordsModalStartWithMigration(startWithMigration))
    dispatch(setEditRecordsModalOpen(true))
  }

  const openEditMetadataModal = () => openRecordEditor()
  const openMigrationModal = () => openRecordEditor(true)

  return {
    nameDetails,
    nameDetailsIsLoading,
    nameOffers,
    nameOffersIsLoading,
    metadata,
    isMetadataLoading,
    roles,
    isRolesLoading,
    openEditMetadataModal,
    openMigrationModal,
    isRecordEditorReady,
  }
}
