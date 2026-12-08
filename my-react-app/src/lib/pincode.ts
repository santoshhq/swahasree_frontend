// State and city for an Indian PIN code, from India Post's public directory (api.postalpincode.in).
// Used by the address form to fill in State and City once a 6-digit PIN is typed. Only the PIN is
// sent. The answer is a suggestion: the customer can still change both fields.

const PINCODE_API = 'https://api.postalpincode.in/pincode/'

export type PinLookup = { state: string; city: string }

type PostOffice = { Name: string; District: string; State: string; DeliveryStatus: string }
type PinResponse = { Status: string; PostOffice: PostOffice[] | null }[]

// India Post still uses some older names; these are the ones our state list spells differently.
const STATE_ALIASES: Record<string, string> = {
  orissa: 'Odisha',
  pondicherry: 'Puducherry',
  uttaranchal: 'Uttarakhand',
  chattisgarh: 'Chhattisgarh',
  'new delhi': 'Delhi',
  'dadra and nagar haveli': 'Dadra and Nagar Haveli and Daman and Diu',
  'daman and diu': 'Dadra and Nagar Haveli and Daman and Diu',
}

function stateName(raw: string): string {
  const name = raw.replace(/&/g, ' and ').replace(/\s+/g, ' ').trim()
  return STATE_ALIASES[name.toLowerCase()] ?? name
}

// A PIN looked up once isn't asked for again in this visit (null: not found).
const cache = new Map<string, PinLookup | null>()

/** State and city (the district) for a PIN, or null when India Post has no record of it. Throws on network errors. */
export async function lookupPincode(pin: string, signal?: AbortSignal): Promise<PinLookup | null> {
  if (cache.has(pin)) return cache.get(pin)!
  const response = await fetch(`${PINCODE_API}${encodeURIComponent(pin)}`, { signal })
  if (!response.ok) throw new Error(`PIN code lookup failed (${response.status})`)
  const [result] = (await response.json()) as PinResponse
  const offices = result?.Status === 'Success' ? result.PostOffice ?? [] : []
  // A delivering post office names the district parcels go to; any office will do otherwise.
  const office = offices.find((o) => o.DeliveryStatus === 'Delivery') ?? offices[0]
  const found = office ? { state: stateName(office.State), city: office.District.replace(/\s*\(.*\)\s*$/, '').trim() } : null
  cache.set(pin, found)
  return found
}
