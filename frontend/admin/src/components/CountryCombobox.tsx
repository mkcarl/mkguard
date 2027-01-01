import * as React from 'react'
import { Popover as PopoverPrimitive } from 'radix-ui'
import { CheckIcon, ChevronDownIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { COUNTRIES, countryByAlpha3, flagEmoji } from '@mkguard/shared'
import { Input } from '@/components/ui/input'

interface CountryComboboxProps {
  value: string
  onChange: (alpha3: string) => void
}

export function CountryCombobox({ value, onChange }: CountryComboboxProps) {
  const [open, setOpen] = React.useState(false)
  const [search, setSearch] = React.useState('')
  const inputRef = React.useRef<HTMLInputElement>(null)

  const selected = value ? countryByAlpha3(value) : undefined

  const filtered = React.useMemo(() => {
    const q = search.toLowerCase()
    if (!q) return COUNTRIES
    return COUNTRIES.filter(
      (c) => c.name.toLowerCase().includes(q) || c.alpha3.toLowerCase().includes(q),
    )
  }, [search])

  function handleSelect(alpha3: string) {
    onChange(alpha3)
    setOpen(false)
    setSearch('')
  }

  return (
    <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
      <PopoverPrimitive.Trigger asChild>
        <button
          type="button"
          className={cn(
            'flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-xs transition-[color,box-shadow] outline-none focus-visible:border-ring focus-visible:ring-[3px] focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
            !selected && 'text-muted-foreground',
          )}
        >
          <span className="flex items-center gap-2 truncate">
            {selected ? (
              <>
                <span>{flagEmoji(selected.alpha2)}</span>
                <span>{selected.name}</span>
              </>
            ) : (
              'Select country…'
            )}
          </span>
          <ChevronDownIcon className="size-4 shrink-0 opacity-50" />
        </button>
      </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Content
          className="z-50 w-[var(--radix-popover-trigger-width)] rounded-md border bg-popover text-popover-foreground shadow-md outline-none"
          align="start"
          sideOffset={4}
          onOpenAutoFocus={(e) => {
            e.preventDefault()
            inputRef.current?.focus()
          }}
        >
          <div className="border-b p-2">
            <Input
              ref={inputRef}
              placeholder="Search country…"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="h-8"
            />
          </div>
          <div className="max-h-60 overflow-y-auto p-1">
            {filtered.length === 0 ? (
              <p className="py-2 text-center text-sm text-muted-foreground">No results</p>
            ) : (
              filtered.map((c) => (
                <button
                  key={c.alpha3}
                  type="button"
                  onClick={() => handleSelect(c.alpha3)}
                  className="flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent hover:text-accent-foreground"
                >
                  <span className="w-6 text-base">{flagEmoji(c.alpha2)}</span>
                  <span className="flex-1 text-left">{c.name}</span>
                  <span className="text-xs text-muted-foreground">{c.alpha3}</span>
                  {value === c.alpha3 && <CheckIcon className="ml-auto size-4" />}
                </button>
              ))
            )}
          </div>
        </PopoverPrimitive.Content>
    </PopoverPrimitive.Root>
  )
}
