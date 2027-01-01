import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, type Profile } from '@/lib/api'
import { Switch } from '@/components/ui/switch'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'

function MaxPeersCell({ profile, onSave, disabled }: { profile: Profile; onSave: (v: number) => void; disabled: boolean }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(String(profile.max_peers))

  function commit() {
    const n = parseInt(value, 10)
    if (!isNaN(n) && n > 0 && n !== profile.max_peers) {
      onSave(n)
    } else {
      setValue(String(profile.max_peers))
    }
    setEditing(false)
  }

  if (editing) {
    return (
      <Input
        type="number"
        min={1}
        value={value}
        onChange={e => setValue(e.target.value)}
        onBlur={commit}
        onKeyDown={e => { if (e.key === 'Enter') commit(); if (e.key === 'Escape') { setValue(String(profile.max_peers)); setEditing(false) } }}
        className="h-7 w-20 text-sm"
        autoFocus
      />
    )
  }

  return (
    <button
      className="rounded px-2 py-0.5 text-sm hover:bg-muted disabled:cursor-not-allowed"
      onClick={() => !disabled && setEditing(true)}
      disabled={disabled}
      title="Click to edit"
    >
      {profile.max_peers}
    </button>
  )
}

export function ProfilesPage() {
  const qc = useQueryClient()

  const { data: profiles = [], isLoading } = useQuery({
    queryKey: ['profiles'],
    queryFn: api.profiles.list,
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: string; body: Parameters<typeof api.profiles.update>[1] }) =>
      api.profiles.update(id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['profiles'] })
      toast.success('Profile updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function handleToggleAdmin(profile: Profile) {
    updateMutation.mutate({ id: profile.id, body: { is_admin: !profile.is_admin } })
  }

  function handleMaxPeers(profile: Profile, max_peers: number) {
    updateMutation.mutate({ id: profile.id, body: { is_admin: profile.is_admin, max_peers } })
  }

  return (
    <div>
      <div className="mb-4">
        <h1 className="text-xl font-semibold">Profiles</h1>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>User</TableHead>
              <TableHead>ID</TableHead>
              <TableHead>Max Devices</TableHead>
              <TableHead>Admin</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {profiles.map((profile) => (
              <TableRow key={profile.id}>
                <TableCell>
                  <div className="flex items-center gap-2">
                    {profile.avatar_url && (
                      <img src={profile.avatar_url} alt="" className="h-7 w-7 rounded-full" />
                    )}
                    <span className="text-sm">{profile.username || '—'}</span>
                  </div>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{profile.id}</TableCell>
                <TableCell>
                  <MaxPeersCell
                    profile={profile}
                    onSave={v => handleMaxPeers(profile, v)}
                    disabled={updateMutation.isPending}
                  />
                </TableCell>
                <TableCell>
                  <Switch
                    checked={profile.is_admin}
                    onCheckedChange={() => handleToggleAdmin(profile)}
                    disabled={updateMutation.isPending}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      )}
    </div>
  )
}
