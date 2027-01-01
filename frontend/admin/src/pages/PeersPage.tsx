import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, type Peer } from '@/lib/api'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import { countryByAlpha3, flagEmoji } from '@mkguard/shared'

export function PeersPage() {
  const qc = useQueryClient()
  const [confirmTarget, setConfirmTarget] = useState<Peer | null>(null)

  const { data: peers = [], isLoading } = useQuery({
    queryKey: ['peers'],
    queryFn: api.peers.list,
  })

  const { data: endpoints = [] } = useQuery({
    queryKey: ['endpoints'],
    queryFn: api.endpoints.list,
  })

  const deleteMutation = useMutation({
    mutationFn: api.peers.delete,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['peers'] })
      toast.success('Peer deleted')
      setConfirmTarget(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const statusMutation = useMutation({
    mutationFn: ({ id, status }: { id: number; status: 'active' | 'inactive' }) =>
      api.peers.setStatus(id, status),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['peers'] })
      toast.success('Status updated')
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function toggleStatus(peer: Peer) {
    const next = peer.status === 'active' ? 'inactive' : 'active'
    statusMutation.mutate({ id: peer.id, status: next })
  }

  const endpointMap = Object.fromEntries(endpoints.map((ep) => [ep.id, ep]))

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Peers</h1>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>User ID</TableHead>
              <TableHead>Endpoint</TableHead>
              <TableHead>VPN IP</TableHead>
              <TableHead>Public Key</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Created At</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {peers.map((peer) => {
              const ep = endpointMap[peer.vpn_endpoint_id]
              const country = ep?.country ? countryByAlpha3(ep.country) : undefined
              return (
                <TableRow key={peer.id}>
                  <TableCell>{peer.id}</TableCell>
                  <TableCell className="max-w-32 truncate font-mono text-xs">{peer.user_id}</TableCell>
                  <TableCell>
                    {ep ? (
                      <span className="flex items-center gap-1.5">
                        {country && <span>{flagEmoji(country.alpha2)}</span>}
                        <span>{ep.name}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">{peer.vpn_endpoint_id}</span>
                    )}
                  </TableCell>
                  <TableCell>{peer.vpn_ip}</TableCell>
                  <TableCell className="max-w-32 truncate font-mono text-xs">{peer.public_key}</TableCell>
                  <TableCell>
                    <button
                      onClick={() => toggleStatus(peer)}
                      disabled={statusMutation.isPending && statusMutation.variables?.id === peer.id}
                      className="cursor-pointer disabled:opacity-50"
                    >
                      <Badge variant={peer.status === 'active' ? 'default' : 'secondary'}>
                        {statusMutation.isPending && statusMutation.variables?.id === peer.id
                          ? '…'
                          : peer.status}
                      </Badge>
                    </button>
                  </TableCell>
                  <TableCell>{new Date(peer.created_at).toLocaleDateString()}</TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="ghost"
                      size="sm"
                      className="text-destructive"
                      onClick={() => setConfirmTarget(peer)}
                      disabled={deleteMutation.isPending && deleteMutation.variables === peer.id}
                    >
                      {deleteMutation.isPending && deleteMutation.variables === peer.id ? 'Deleting…' : 'Delete'}
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      )}

      <ConfirmDialog
        open={!!confirmTarget}
        title="Delete Peer"
        description={`Delete peer ${confirmTarget?.id} (${confirmTarget?.vpn_ip})?`}
        isPending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate(confirmTarget!.id)}
        onCancel={() => setConfirmTarget(null)}
      />
    </div>
  )
}
