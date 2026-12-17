import { authFetch } from '../authFetch'

export const logout = async () => {
  const res = await authFetch(`/api/auth/logout`, {
    method: 'POST',
  })

  if (!res.ok) return false

  const data = await res.json()
  return data.success
}
