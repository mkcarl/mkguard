import { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { api, type Endpoint } from '@/lib/api'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@/components/ui/dialog'
import { ConfirmDialog } from '@/components/ConfirmDialog'
import { CountryCombobox } from '@/components/CountryCombobox'
import { countryByAlpha3, flagEmoji } from '@mkguard/shared'

type EndpointForm = {
  name: string
  country: string
  public_ip: string
  port: string
  server_public_key: string
  subnet: string
  tags: string
  description: string
}

const emptyForm: EndpointForm = { name: '', country: '', public_ip: '', port: '', server_public_key: '', subnet: '10.0.0.0/24', tags: '', description: '' }

export function EndpointsPage() {
  const qc = useQueryClient()
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editing, setEditing] = useState<Endpoint | null>(null)
  const [form, setForm] = useState<EndpointForm>(emptyForm)
  const [confirmTarget, setConfirmTarget] = useState<Endpoint | null>(null)

  const { data: endpoints = [], isLoading } = useQuery({
    queryKey: ['endpoints'],
    queryFn: api.endpoints.list,
  })

  const createMutation = useMutation({
    mutationFn: (body: Parameters<typeof api.endpoints.create>[0]) => api.endpoints.create(body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['endpoints'] })
      toast.success('Endpoint created')
      closeDialog()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const updateMutation = useMutation({
    mutationFn: ({ id, body }: { id: number; body: Parameters<typeof api.endpoints.update>[1] }) =>
      api.endpoints.update(id, body),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['endpoints'] })
      toast.success('Endpoint updated')
      closeDialog()
    },
    onError: (e: Error) => toast.error(e.message),
  })

  const deleteMutation = useMutation({
    mutationFn: api.endpoints.delete,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['endpoints'] })
      toast.success('Endpoint deleted')
      setConfirmTarget(null)
    },
    onError: (e: Error) => toast.error(e.message),
  })

  function openCreate() {
    setEditing(null)
    setForm(emptyForm)
    setDialogOpen(true)
  }

  function openEdit(ep: Endpoint) {
    setEditing(ep)
    setForm({ name: ep.name, country: ep.country, public_ip: ep.public_ip, port: String(ep.port), server_public_key: ep.server_public_key, subnet: ep.subnet, tags: ep.tags.join(', '), description: ep.description })
    setDialogOpen(true)
  }

  function closeDialog() {
    setDialogOpen(false)
    setEditing(null)
    setForm(emptyForm)
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    const tags = form.tags.split(',').map(t => t.trim()).filter(Boolean)
    const body = { name: form.name, country: form.country, public_ip: form.public_ip, port: Number(form.port), server_public_key: form.server_public_key, subnet: form.subnet, tags, description: form.description }
    if (editing) {
      updateMutation.mutate({ id: editing.id, body })
    } else {
      createMutation.mutate(body)
    }
  }

  function handleDelete(ep: Endpoint) {
    setConfirmTarget(ep)
  }

  const isPending = createMutation.isPending || updateMutation.isPending

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <h1 className="text-xl font-semibold">Endpoints</h1>
        <Button size="sm" onClick={openCreate}>Add Endpoint</Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground">Loading…</p>
      ) : (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>ID</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Country</TableHead>
              <TableHead>Public IP</TableHead>
              <TableHead>Port</TableHead>
              <TableHead>Server Public Key</TableHead>
              <TableHead>Created At</TableHead>
              <TableHead className="text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {endpoints.map((ep) => {
              const country = ep.country ? countryByAlpha3(ep.country) : undefined
              return (
                <TableRow key={ep.id}>
                  <TableCell>{ep.id}</TableCell>
                  <TableCell>{ep.name}</TableCell>
                  <TableCell>
                    {country ? (
                      <span className="flex items-center gap-1.5">
                        <span>{flagEmoji(country.alpha2)}</span>
                        <span>{country.name}</span>
                      </span>
                    ) : (
                      <span className="text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell>{ep.public_ip}</TableCell>
                  <TableCell>{ep.port}</TableCell>
                  <TableCell className="max-w-48 truncate font-mono text-xs">{ep.server_public_key}</TableCell>
                  <TableCell>{new Date(ep.created_at).toLocaleDateString()}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="sm" className="mr-1" onClick={() => openEdit(ep)}>
                      Edit
                    </Button>
                    <Button variant="ghost" size="sm" className="text-destructive" onClick={() => handleDelete(ep)}>
                      Delete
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
        title="Delete Endpoint"
        description={`Delete endpoint "${confirmTarget?.name}"? All associated peers will also be deleted.`}
        isPending={deleteMutation.isPending}
        onConfirm={() => deleteMutation.mutate(confirmTarget!.id)}
        onCancel={() => setConfirmTarget(null)}
      />

      <Dialog open={dialogOpen} onOpenChange={(open) => { if (!open) closeDialog() }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{editing ? 'Edit Endpoint' : 'Add Endpoint'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-1">
              <Label htmlFor="name">Name</Label>
              <Input
                id="name"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label>Country</Label>
              <CountryCombobox
                value={form.country}
                onChange={(alpha3) => setForm({ ...form, country: alpha3 })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="public_ip">Public IP</Label>
              <Input
                id="public_ip"
                value={form.public_ip}
                onChange={(e) => setForm({ ...form, public_ip: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="port">Port</Label>
              <Input
                id="port"
                type="number"
                value={form.port}
                onChange={(e) => setForm({ ...form, port: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="server_public_key">Server Public Key</Label>
              <Input
                id="server_public_key"
                value={form.server_public_key}
                onChange={(e) => setForm({ ...form, server_public_key: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="subnet">Subnet (CIDR)</Label>
              <Input
                id="subnet"
                placeholder="10.0.0.0/24"
                value={form.subnet}
                onChange={(e) => setForm({ ...form, subnet: e.target.value })}
                required
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="tags">Tags <span className="text-muted-foreground font-normal">(comma-separated)</span></Label>
              <Input
                id="tags"
                placeholder="adblock, netflix, streaming"
                value={form.tags}
                onChange={(e) => setForm({ ...form, tags: e.target.value })}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="description">Description</Label>
              <Input
                id="description"
                placeholder="Short description shown to users"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={closeDialog}>Cancel</Button>
              <Button type="submit" disabled={isPending}>
                {isPending ? 'Saving…' : editing ? 'Save' : 'Create'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
