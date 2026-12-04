import Label from '@/components/ui/label'
import { beautifyName } from '@/lib/ens'
import { Avatar } from 'ethereum-identity-kit'
import Link from 'next/link'
import React from 'react'
import { Address, isAddress } from 'viem'

interface UserRowProps {
  name: string
  address: Address
  role: 'user' | 'owner' | 'owner & user'
  onClick: () => void
}

const UserRow: React.FC<UserRowProps> = ({ name, address, role, onClick }) => {
  return (
    <Link
      prefetch={true}
      key={address || name}
      href={`/profile/${address || name}`}
      onClick={onClick}
      className='hover:bg-primary/10 flex w-full items-center gap-3 rounded-md p-3 text-left transition-colors'
    >
      <Avatar name={name} style={{ width: '36px', height: '36px', borderRadius: '50%' }} />
      <div
        className='text-foreground flex flex-col gap-px truncate font-semibold'
        style={{ maxWidth: 'calc(100% - 48px)' }}
      >
        <div className='flex items-center gap-1.5'>
          <p className='max-w-full truncate text-lg'>{isAddress(name) ? name : beautifyName(name)}</p>
          <Label className='h-4.5! pt-0.5! text-xs! uppercase' label={role} />
        </div>
        {address && <p className='text-md text-foreground/60 max-w-full truncate pt-0.5'>{address}</p>}
      </div>
    </Link>
  )
}

export default UserRow
