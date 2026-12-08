import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router'
import { FacebookIcon, InstagramIcon, SearchIcon, YouTubeIcon } from '../../components/Icons'
import { ErrorState, Loading } from '../../components/ui'
import {
  deletePromotion, deletePromotions, getAdminPromotions, markPromotionOpened, PROMOTIONS_CHANGED_EVENT, resendPromotionReward,
  sendPromotionReward, setPromotionStatus,
  type AdminPromotion, type PromotionPlatform, type PromotionReviewStatus, type PromotionTab, type RewardCouponInput,
} from '../../lib/adminApi'
import { allowed, useAdminAccess, useCan } from '../../lib/adminAccess'
import { discountText, money, orderDate, plural } from '../../lib/format'
import { panel } from '../../lib/panelPath'
import { useDebouncedValue } from '../../lib/useDebouncedValue'
import { useFetch } from '../../lib/useFetch'
import { AdminPageHead, ConfirmButton, Toast } from './AdminUi'
import { ChevronDownIcon, DeleteIcon, ExternalLinkIcon, MailIcon, PhoneIcon, PromotionsIcon } from './AdminIcons'

// Submissions per page.
const PAGE = 10
const TABS: [PromotionTab, string][] = [['all', 'All'], ['pending', 'Pending'], ['approved', 'Approved'], ['rejected', 'Rejected']]

const PLATFORMS: Record<PromotionPlatform, { label: string; icon: (size: number) => ReactNode }> = {
  instagram: { label: 'Instagram', icon: (s) => <InstagramIcon size={s} /> },
  youtube: { label: 'YouTube', icon: (s) => <YouTubeIcon size={s} /> },
  facebook: { label: 'Facebook', icon: (s) => <FacebookIcon size={s} /> },
}

const STATUS_LABEL: Record<PromotionReviewStatus, string> = { pending: 'Pending', approved: 'Approved', rejected: 'Rejected' }

const EMPTY: Record<PromotionTab, string> = {
  all: 'No promotions yet. They appear here when customers send the Promote us form.',
  pending: 'Nothing waiting for review. You’re all caught up.',
  approved: 'No promotions approved yet.',
  rejected: 'No promotions rejected.',
}

// The menu's red number is asked again after anything here changes it.
const badgeChanged = () => window.dispatchEvent(new Event(PROMOTIONS_CHANGED_EVENT))

// The backend sends UTC without a timezone suffix (as orderDate in lib/format.ts reads it).
const parseUtc = (iso: string) => new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(iso) ? iso : `${iso}Z`)

/** The day it came in: "Today, 3:45 pm", "Yesterday, 9:10 am", or "19 Oct 2026" for anything older. */
function dayLabel(iso: string): string {
  const date = parseUtc(iso)
  const time = date.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  const days = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(date).setHours(0, 0, 0, 0)) / 86_400_000)
  if (days === 0) return `Today, ${time}`
  if (days === 1) return `Yesterday, ${time}`
  return date.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

const initials = (name: string) =>
  name.trim().split(/\s+/).slice(0, 2).map((w) => w[0]?.toUpperCase() ?? '').join('') || '?'

/** Page buttons: the first, the last, and one either side of the current one, with "…" between. */
function pageNumbers(page: number, pages: number): (number | '…')[] {
  const out: (number | '…')[] = []
  for (let n = 1; n <= pages; n++) {
    if (n === 1 || n === pages || Math.abs(n - page) <= 1) out.push(n)
    else if (out[out.length - 1] !== '…') out.push('…')
  }
  return out
}

/** "instagram.com/p/Cx…" — enough of the link to recognise it without the https://www. */
const shortLink = (link: string) => link.replace(/^https?:\/\/(www\.|m\.)?/i, '').replace(/\/$/, '')

/**
 * Promotion enquiries: customers' social media posts about their orders, sent from the shop's
 * Promote us page. The team opens each one, checks the posts, then approves (and emails a coupon)
 * or rejects it. Managers see this when the owner ticks "Promotion enquiries" for them.
 */
export function PromotionsPage() {
  const can = useCan('promotions')
  const canOpenOrders = allowed(useAdminAccess(), 'orders')
  const [params, setParams] = useSearchParams()
  const tab: PromotionTab = TABS.some(([s]) => s === params.get('filter')) ? (params.get('filter') as PromotionTab) : 'all'
  const platformParam = params.get('platform')
  const platform = platformParam && platformParam in PLATFORMS ? (platformParam as PromotionPlatform) : undefined
  const page = Math.max(1, Number(params.get('page')) || 1)
  const q = params.get('q') ?? ''
  // What's typed in the search box; it goes into the address (and to the server) after a short pause.
  const [search, setSearch] = useState(q)
  const debounced = useDebouncedValue(search.trim(), 350)

  const promotions = useFetch(
    (signal) => getAdminPromotions({ review_status: tab, platform, search: q || undefined, page, limit: PAGE }, signal),
    `admin-promotions|${tab}|${platform ?? ''}|${q}|${page}`,
  )
  const listKey = `${tab}|${platform ?? ''}|${q}|${page}`
  // Ticked and opened submissions only belong to the list on screen: a new page, tab or search starts fresh.
  const [selection, setSelection] = useState<{ key: string; ids: Set<string> }>({ key: listKey, ids: new Set() })
  const [expanded, setExpanded] = useState<{ key: string; ids: Set<string> }>({ key: listKey, ids: new Set() })
  // Changes made since the list loaded (opened, approved, rejected), shown without reloading the list,
  // so a submission approved in the Pending tab doesn't vanish while it's still being looked at.
  const [changed, setChanged] = useState<{ data: unknown; rows: Record<string, AdminPromotion> }>({ data: null, rows: {} })
  const [busy, setBusy] = useState<string | null>(null)
  const [toast, setToast] = useState<{ message: string; kind: 'success' | 'error' } | null>(null)

  const local = changed.data === promotions.data ? changed.rows : {}
  const rows = (promotions.data?.data ?? []).map((p) => local[p.promotion_id] ?? p)
  const counts = promotions.data?.counts
  const total = promotions.data?.pagination.total_promotions ?? 0
  const pages = promotions.data?.pagination.total_pages ?? 0
  const isOpen = (id: string) => expanded.key === listKey && expanded.ids.has(id)
  const selected = selection.key === listKey ? new Set([...selection.ids].filter((id) => rows.some((p) => p.promotion_id === id))) : new Set<string>()
  const filtered = !!(platform || q)

  const go = (changes: Record<string, string | null>, replace = false) => {
    const next = new URLSearchParams(params)
    for (const [k, v] of Object.entries(changes)) {
      if (v) next.set(k, v)
      else next.delete(k)
    }
    if (!('page' in changes)) next.delete('page')
    setParams(next, { replace })
  }

  // The search box reaches the address after a pause in typing.
  useEffect(() => {
    if (debounced !== q) go({ q: debounced || null }, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [debounced])

  // A page past the end (the last one emptied by a delete, or an old link): show the last page there is.
  useEffect(() => {
    if (promotions.data && page > Math.max(1, pages)) go({ page: pages > 1 ? String(pages) : null }, true)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [promotions.data, page, pages])

  const goToPage = (n: number) => {
    go({ page: n > 1 ? String(n) : null })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  const remember = (row: AdminPromotion) =>
    setChanged((c) => ({ data: promotions.data, rows: { ...(c.data === promotions.data ? c.rows : {}), [row.promotion_id]: row } }))

  const toggle = (id: string) => {
    const ids = new Set(selected)
    if (ids.has(id)) ids.delete(id)
    else ids.add(id)
    setSelection({ key: listKey, ids })
  }
  const allChecked = rows.length > 0 && rows.every((p) => selected.has(p.promotion_id))
  const clearSelection = () => setSelection({ key: listKey, ids: new Set() })

  // Opening a new submission marks it as opened, for the owner and for managers allowed to edit.
  const toggleOpen = async (p: AdminPromotion) => {
    const ids = new Set(expanded.key === listKey ? expanded.ids : [])
    const opening = !ids.has(p.promotion_id)
    if (opening) ids.add(p.promotion_id)
    else ids.delete(p.promotion_id)
    setExpanded({ key: listKey, ids })
    if (!opening || p.is_opened || !can.edit) return
    remember({ ...p, is_opened: true })
    try {
      await markPromotionOpened(p.promotion_id)
      badgeChanged()
    } catch (err) {
      remember(p)
      setToast({ message: (err as Error).message, kind: 'error' })
    }
  }

  const review = async (p: AdminPromotion, status: PromotionReviewStatus) => {
    setBusy(p.promotion_id)
    try {
      // The old note (from before coupons were sent from here) is kept as it was.
      const { data } = await setPromotionStatus(p.promotion_id, status, p.admin_note)
      remember(data)
      badgeChanged()
      setToast({
        message: status === 'rejected' ? `${p.full_name}'s promotion was rejected.` : 'Moved back to pending.',
        kind: 'success',
      })
    } catch (err) {
      setToast({ message: (err as Error).message, kind: 'error' })
    } finally {
      setBusy(null)
    }
  }

  // Approve: a new one-time coupon, emailed to the customer.
  const sendReward = async (p: AdminPromotion, input: RewardCouponInput): Promise<boolean> => {
    setBusy(p.promotion_id)
    try {
      const res = await sendPromotionReward(p.promotion_id, input)
      remember(res.data)
      badgeChanged()
      setToast({ message: res.message, kind: res.email_queued ? 'success' : 'error' })
      return true
    } catch (err) {
      setToast({ message: (err as Error).message, kind: 'error' })
      return false
    } finally {
      setBusy(null)
    }
  }

  const resendReward = async (p: AdminPromotion) => {
    setBusy(p.promotion_id)
    try {
      const res = await resendPromotionReward(p.promotion_id)
      remember(res.data)
      setToast({ message: res.message, kind: 'success' })
    } catch (err) {
      setToast({ message: (err as Error).message, kind: 'error' })
    } finally {
      setBusy(null)
    }
  }

  // After a delete the page is loaded again, so the tab numbers and pages stay right.
  const remove = async (p: AdminPromotion) => {
    try {
      await deletePromotion(p.promotion_id)
      setToast({ message: `${p.full_name}'s promotion was deleted.`, kind: 'success' })
      promotions.reload()
      badgeChanged()
    } catch (err) {
      setToast({ message: (err as Error).message, kind: 'error' })
    }
  }

  const removeSelected = async () => {
    try {
      const res = await deletePromotions([...selected])
      clearSelection()
      setToast({ message: `${plural(res.deleted_count, 'promotion', 'promotions')} deleted.`, kind: 'success' })
      promotions.reload()
      badgeChanged()
    } catch (err) {
      setToast({ message: (err as Error).message, kind: 'error' })
    }
  }

  return (
    <>
      <AdminPageHead
        title="Promotion enquiries"
        subtitle="Customers who shared their order on social media, from the shop's Promote us page. Check the posts, then approve and send a coupon, or reject."
      />

      <div className="toolbar enquiry-toolbar promo-toolbar">
        <div className="segmented" role="group" aria-label="Filter by review status">
          {TABS.map(([value, label]) => (
            <button key={value} aria-pressed={tab === value} onClick={() => go({ filter: value === 'all' ? null : value })}>
              {label}
              {counts && <span className={`enquiry-tab__count${value === 'pending' && counts.pending > 0 ? ' is-unread' : ''}`}>{counts[value]}</span>}
            </button>
          ))}
        </div>
        <div className="promo-toolbar__filters">
          <label className="toolbar__select">
            <span className="visually-hidden">Platform</span>
            <select className="admin-input" value={platform ?? ''} onChange={(e) => go({ platform: e.target.value || null })}>
              <option value="">All platforms</option>
              {(Object.keys(PLATFORMS) as PromotionPlatform[]).map((key) => <option key={key} value={key}>{PLATFORMS[key].label}</option>)}
            </select>
          </label>
          <div className="admin-search admin-search--inline">
            <SearchIcon size={18} />
            <label htmlFor="promotion-search" className="visually-hidden">Search promotions</label>
            <input id="promotion-search" placeholder="Name, email, mobile or order ID" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>
      </div>

      {can.delete && rows.length > 0 && (
        <div className="enquiry-select promo-select">
          <label className="enquiry-select__all">
            <input type="checkbox" checked={allChecked}
              onChange={() => setSelection({ key: listKey, ids: allChecked ? new Set() : new Set(rows.map((p) => p.promotion_id)) })} />
            <span>{selected.size > 0 ? `${selected.size} selected` : 'Select all on this page'}</span>
          </label>
          {selected.size > 0 && (
            <>
              <ConfirmButton
                label={`Delete ${selected.size} selected`}
                confirm={{
                  title: `Delete ${plural(selected.size, 'promotion', 'promotions')}?`,
                  message: <p>{selected.size === 1 ? 'The submission is' : `All ${selected.size} submissions are`} removed for good. This can't be undone.</p>,
                  confirmLabel: selected.size === 1 ? 'Delete promotion' : `Delete ${selected.size} promotions`,
                }}
                className="admin-button admin-button--danger-ghost"
                onConfirm={removeSelected}
              />
              <button className="text-button" onClick={clearSelection}>Clear</button>
            </>
          )}
        </div>
      )}

      {promotions.loading && !promotions.data ? (
        <Loading />
      ) : promotions.error ? (
        <ErrorState message={promotions.error.message} onRetry={promotions.reload} />
      ) : rows.length === 0 ? (
        filtered ? (
          <div className="panel panel__empty">{q ? `No promotions match “${q}”.` : 'No promotions match these filters.'}</div>
        ) : (
          <div className="panel empty-panel">
            <span className="empty-panel__icon"><PromotionsIcon size={26} /></span>
            <p>{EMPTY[tab]}</p>
          </div>
        )
      ) : (
        <ul className={`enquiry-list${promotions.loading ? ' is-loading' : ''}`} aria-busy={promotions.loading || undefined}>
          {rows.map((p) => {
            const open = isOpen(p.promotion_id)
            const bodyId = `promotion-${p.promotion_id}`
            const statusLabel = p.is_opened ? STATUS_LABEL[p.review_status] : 'New'
            return (
              <li key={p.promotion_id} className={`enquiry-card promo-card${p.is_opened ? '' : ' is-unread'}${open ? ' is-open' : ''}${selected.has(p.promotion_id) ? ' is-selected' : ''}`}>
                <div className="enquiry-card__head">
                  {can.delete && (
                    <input type="checkbox" className="enquiry-card__check" aria-label={`Select ${p.full_name}'s promotion`}
                      checked={selected.has(p.promotion_id)} onChange={() => toggle(p.promotion_id)} />
                  )}
                  <button type="button" className="enquiry-card__toggle" aria-expanded={open} aria-controls={bodyId} onClick={() => toggleOpen(p)}>
                    <span className="enquiry-card__avatar" aria-hidden>{initials(p.full_name)}</span>
                    <span className="enquiry-card__who">
                      <strong className="enquiry-card__name">{p.full_name}</strong>
                      <span className="promo-card__meta">
                        <time className="enquiry-card__day" dateTime={p.created_at} title={orderDate(p.created_at)}>{dayLabel(p.created_at)}</time>
                        <span className="promo-card__order">Order {p.order_id}</span>
                      </span>
                    </span>
                    <span className="promo-card__platforms" aria-label={p.platforms.map((x) => PLATFORMS[x.platform]?.label).join(', ')}>
                      {p.platforms.map((x) => <span key={x.platform} title={PLATFORMS[x.platform]?.label}>{PLATFORMS[x.platform]?.icon(15)}</span>)}
                    </span>
                    <span className={`enquiry-card__status promo-status promo-status--${p.is_opened ? p.review_status : 'new'}`}>{statusLabel}</span>
                    <span className="enquiry-card__chevron"><ChevronDownIcon /></span>
                    <span className="visually-hidden">{open ? 'Close submission' : 'Open submission'}</span>
                  </button>
                </div>

                {open && (
                  <div id={bodyId} className="enquiry-card__body">
                    <div className="enquiry-card__contact">
                      <a href={`mailto:${p.email_id}`}><MailIcon size={16} />{p.email_id}</a>
                      <a href={`tel:${p.mobile_number}`}><PhoneIcon size={16} />{p.mobile_number}</a>
                      {canOpenOrders ? (
                        <Link to={panel(`/admin/orders/${encodeURIComponent(p.order_id)}`)} className="promo-card__order-link">View order {p.order_id}</Link>
                      ) : (
                        <span className="enquiry-card__subject">Order {p.order_id}</span>
                      )}
                    </div>

                    <ul className="promo-links" role="list" aria-label="Posts">
                      {p.platforms.map((x) => (
                        <li key={x.platform}>
                          <span className={`promo-links__icon promo-links__icon--${x.platform}`}>{PLATFORMS[x.platform]?.icon(18)}</span>
                          <span className="promo-links__text">
                            <strong>{PLATFORMS[x.platform]?.label ?? x.platform}</strong>
                            <span>{shortLink(x.link)}</span>
                          </span>
                          <a href={x.link} target="_blank" rel="noopener noreferrer nofollow" className="admin-button admin-button--ghost promo-links__open">
                            Open post <ExternalLinkIcon size={15} />
                          </a>
                        </li>
                      ))}
                    </ul>

                    {p.reward_coupon ? (
                      <RewardSent p={p} canResend={can.edit} busy={busy === p.promotion_id} onResend={() => resendReward(p)} />
                    ) : can.edit && p.review_status !== 'rejected' ? (
                      <RewardForm id={bodyId} busy={busy === p.promotion_id} email={p.email_id} onSend={(input) => sendReward(p, input)} />
                    ) : null}
                    {!p.reward_coupon && p.admin_note && <p className="enquiry-card__message">{p.admin_note}</p>}

                    <div className="enquiry-card__actions">
                      <span className="enquiry-card__received">
                        Received {orderDate(p.created_at)}
                        {p.reviewed_at && p.review_status !== 'pending' && ` · ${STATUS_LABEL[p.review_status]} ${orderDate(p.reviewed_at)}`}
                      </span>
                      {can.delete && (
                        <ConfirmButton
                          label={`Delete ${p.full_name}'s promotion`}
                          icon={<DeleteIcon />}
                          confirm={{
                            title: 'Delete this promotion?',
                            message: <p>{p.full_name}'s submission is removed for good. This can't be undone.</p>,
                            confirmLabel: 'Delete promotion',
                          }}
                          onConfirm={() => remove(p)}
                        />
                      )}
                      {can.edit && (
                        <>
                          {p.review_status !== 'pending' && (
                            <button type="button" className="text-button" disabled={busy === p.promotion_id} onClick={() => review(p, 'pending')}>
                              Move to pending
                            </button>
                          )}
                          {p.review_status !== 'rejected' && (
                            <button type="button" className="admin-button admin-button--danger-ghost" disabled={busy === p.promotion_id} onClick={() => review(p, 'rejected')}>
                              Reject
                            </button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {total > 0 && rows.length > 0 && (
        <div className="orders-pager">
          <p className="orders-pager__showing">
            Showing {(page - 1) * PAGE + 1}–{(page - 1) * PAGE + rows.length} of {plural(total, 'promotion', 'promotions')}
          </p>
          {pages > 1 && (
            <nav className="admin-pager enquiry-pager" aria-label="Pages">
              <button className="admin-button admin-button--ghost" disabled={page <= 1} onClick={() => goToPage(page - 1)}>Previous</button>
              {pageNumbers(page, pages).map((n, i) => n === '…' ? (
                <span key={`gap-${i}`} className="enquiry-pager__gap" aria-hidden>…</span>
              ) : (
                <button key={n} className={`enquiry-pager__num${n === page ? ' is-current' : ''}`}
                  aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`} onClick={() => goToPage(n)}>
                  {n}
                </button>
              ))}
              <button className="admin-button admin-button--ghost" disabled={page >= pages} onClick={() => goToPage(page + 1)}>Next</button>
            </nav>
          )}
        </div>
      )}

      <Toast message={toast?.message ?? null} kind={toast?.kind} onDone={() => setToast(null)} />
    </>
  )
}

/** Approve with a thank-you coupon: the discount, then one button makes the one-time code and emails it. */
function RewardForm({ id, busy, email, onSend }: {
  id: string
  busy: boolean
  email: string
  onSend: (input: RewardCouponInput) => Promise<boolean>
}) {
  const [type, setType] = useState<RewardCouponInput['discount_type']>('percentage')
  const [value, setValue] = useState('10')
  const [maxOff, setMaxOff] = useState('200')
  const [minOrder, setMinOrder] = useState('')
  const [days, setDays] = useState('30')
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const v = Number(value), m = Number(maxOff), min = Number(minOrder), d = Number(days)
    if (!(v > 0) || (type === 'percentage' && v > 100)) return setError(type === 'percentage' ? 'Enter a discount from 1 to 100%.' : 'Enter the discount in rupees.')
    if (type === 'percentage' && !(m > 0)) return setError('Enter the most the coupon can take off, in rupees.')
    if (minOrder && !(min > 0)) return setError('Enter a minimum order in rupees, or leave it empty.')
    if (!Number.isInteger(d) || d < 1 || d > 365) return setError('Valid for 1 to 365 days.')
    setError(null)
    await onSend({
      discount_type: type,
      discount_value: v,
      ...(type === 'percentage' ? { max_discount_amount: m } : {}),
      ...(minOrder ? { min_subtotal: min } : {}),
      valid_days: d,
    })
  }

  return (
    <form className="promo-reward" onSubmit={submit} noValidate>
      <p className="promo-reward__title">Reward coupon <span>· a new one-time code, emailed to {email}</span></p>
      <div className="promo-reward__grid">
        <div className="admin-field">
          <label htmlFor={`${id}-type`} className="admin-label">Discount</label>
          <select id={`${id}-type`} className="admin-input" value={type} onChange={(e) => setType(e.target.value as RewardCouponInput['discount_type'])}>
            <option value="percentage">Percent (%)</option>
            <option value="fixed_amount">Rupees (₹)</option>
          </select>
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-value`} className="admin-label">{type === 'percentage' ? 'Percent off' : 'Amount off (₹)'}</label>
          <input id={`${id}-value`} className="admin-input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} />
        </div>
        {type === 'percentage' && (
          <div className="admin-field">
            <label htmlFor={`${id}-max`} className="admin-label">Up to (₹)</label>
            <input id={`${id}-max`} className="admin-input" inputMode="decimal" value={maxOff} onChange={(e) => setMaxOff(e.target.value)} />
          </div>
        )}
        <div className="admin-field">
          <label htmlFor={`${id}-min`} className="admin-label">Min. order (₹)</label>
          <input id={`${id}-min`} className="admin-input" inputMode="decimal" placeholder="None" value={minOrder} onChange={(e) => setMinOrder(e.target.value)} />
        </div>
        <div className="admin-field">
          <label htmlFor={`${id}-days`} className="admin-label">Valid for (days)</label>
          <input id={`${id}-days`} className="admin-input" inputMode="numeric" value={days} onChange={(e) => setDays(e.target.value.replace(/\D/g, ''))} />
        </div>
      </div>
      {error && <p className="field__error" role="alert">{error}</p>}
      <button type="submit" className="admin-button promo-reward__send" disabled={busy} aria-busy={busy || undefined}>
        {busy ? 'Sending…' : 'Approve & email coupon'}
      </button>
    </form>
  )
}

/** The coupon already sent for this submission, with a way to email it again. */
function RewardSent({ p, canResend, busy, onResend }: { p: AdminPromotion; canResend: boolean; busy: boolean; onResend: () => void }) {
  const c = p.reward_coupon!
  return (
    <div className="promo-reward promo-reward--sent">
      <p className="promo-reward__title">Reward coupon sent</p>
      <p className="promo-reward__coupon">
        <span className="promo-reward__code">{c.code}</span>
        <span>{discountText(c)}{c.min_subtotal ? ` · orders above ${money(c.min_subtotal)}` : ''}</span>
      </p>
      <p className="promo-reward__meta">
        Valid till {orderDate(c.ends_at)} · one order · emailed to {p.email_id} {orderDate(c.last_emailed_at ?? c.sent_at)}
      </p>
      {canResend && (
        <button type="button" className="admin-button admin-button--ghost promo-reward__send" disabled={busy} onClick={onResend}>
          {busy ? 'Sending…' : 'Resend email'}
        </button>
      )}
    </div>
  )
}
