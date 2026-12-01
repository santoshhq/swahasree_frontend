import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link, NavLink, useLocation } from 'react-router'
import { titleCase } from '../lib/display'
import { plural } from '../lib/format'
import type { Category } from '../lib/types'
import { useMediaQuery } from '../lib/useMediaQuery'
import { useAuth } from '../state/auth'
import { useCart } from '../state/cart'
import { useSignIn } from '../state/signIn'
import { HeaderCelebration } from './HeaderCelebration'
import { CartIcon, CloseIcon, LockIcon, MenuIcon, SearchIcon, UserIcon } from './Icons'
import { StoreLogo } from './StoreLogo'
import { categoryLink } from './home/catalog'

const PRIMARY_CATEGORIES = [
  { label: 'Pickles', names: /^(?:andhra )?pickles?$/i },
  { label: 'Podis', names: /^(?:andhra )?(?:podis?|podies|podulu)$/i },
  { label: 'Sweets', names: /^(?:traditional )?sweets?$/i },
  { label: 'Snacks', names: /^(?:crunchy )?snacks?$/i },
]

const SECONDARY_LINKS = [
  { to: '/bulk-orders', label: 'Bulk Orders' },
  { to: '/track-order', label: 'Track Order' },
  { to: '/blog', label: 'Journal' },
]

const DESKTOP_QUERY = '(min-width: 1024px)'

function inSection(pathname: string, to: string) {
  return pathname === to || pathname.startsWith(`${to}/`)
}

function categoryItem(category: Category, label = titleCase(category.category_name)) {
  const to = categoryLink(category)
  return {
    to,
    label,
    children: category.sub_categories.filter((sub) => sub.product_count > 0)
      .map((sub) => ({ to: `${to}/${encodeURIComponent(sub.name)}`, label: sub.name })),
  }
}

type CategoryItem = ReturnType<typeof categoryItem>
type LinkItem = { to: string; label: string }
type HeaderProps = {
  categories: Category[]
  searchOpen: boolean
  searchId: string
  searchTrigger: RefObject<HTMLButtonElement | null>
  onToggleSearch: () => void
}

function categoryNavigation(categories: Category[]) {
  const remaining = categories.filter((category) => category.product_count > 0)
  const primary = PRIMARY_CATEGORIES.flatMap(({ names, label }) => {
    const index = remaining.findIndex((category) => names.test(category.category_name.trim()))
    if (index < 0) return []
    const [category] = remaining.splice(index, 1)
    return [categoryItem(category, label)]
  })
  return { primary, extra: remaining.map((category) => categoryItem(category)) }
}

export function Header(props: HeaderProps) {
  const { key, pathname } = useLocation()
  const sentinel = useRef<HTMLDivElement>(null)
  const [scrolled, setScrolled] = useState(false)

  useEffect(() => {
    const marker = sentinel.current
    if (!marker) return
    const observer = new IntersectionObserver(([entry]) => {
      setScrolled(entry.boundingClientRect.bottom <= 0)
    })
    observer.observe(marker)
    return () => observer.disconnect()
  }, [])

  return (
    <>
      <div className="site-header-sentinel" ref={sentinel} aria-hidden />
      <header className="site-header" data-scrolled={scrolled}>
        <HeaderBar key={key} {...props} pathname={pathname} />
        <HeaderCelebration />
      </header>
    </>
  )
}

function HeaderBar({ categories, pathname, searchOpen, searchId, searchTrigger, onToggleSearch }: HeaderProps & { pathname: string }) {
  const { count } = useCart()
  const { session } = useAuth()
  const { openSignIn } = useSignIn()
  const isDesktop = useMediaQuery(DESKTOP_QUERY)
  const [panel, setPanel] = useState<string | null>(null)
  const [drawerOpen, setDrawerOpen] = useState(false)
  const drawer = useRef<HTMLDialogElement>(null)
  const drawerId = useId()
  const checkout = pathname === '/checkout'
  const { primary, extra } = categoryNavigation(categories)
  const moreLinks = [...extra, ...SECONDARY_LINKS]
  const closePanel = () => setPanel(null)
  const togglePanel = (name: string) => setPanel((current) => current === name ? null : name)

  useEffect(() => {
    if (!panel) return
    const desktop = window.matchMedia(DESKTOP_QUERY)
    const dismissOutside = (event: Event) => {
      const target = event.target
      if (target instanceof Element && target.closest('[data-header-disclosure]')?.getAttribute('data-header-disclosure') === panel) return
      setPanel(null)
    }
    const dismissDropdownOnResize = () => {
      if (!desktop.matches) setPanel(null)
    }
    document.addEventListener('pointerdown', dismissOutside)
    document.addEventListener('focusin', dismissOutside)
    desktop.addEventListener('change', dismissDropdownOnResize)
    return () => {
      document.removeEventListener('pointerdown', dismissOutside)
      document.removeEventListener('focusin', dismissOutside)
      desktop.removeEventListener('change', dismissDropdownOnResize)
    }
  }, [panel])

  useEffect(() => {
    if (!drawerOpen) return
    const desktop = window.matchMedia(DESKTOP_QUERY)
    const closeOnDesktop = () => {
      if (desktop.matches) drawer.current?.close()
    }
    desktop.addEventListener('change', closeOnDesktop)
    return () => desktop.removeEventListener('change', closeOnDesktop)
  }, [drawerOpen])

  const handleEscape = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Escape' || !panel || event.defaultPrevented) return
    const disclosure = (event.target as Element).closest('[data-header-disclosure]')
    disclosure?.querySelector('button')?.focus()
    closePanel()
    event.preventDefault()
  }

  const openDrawer = () => {
    closePanel()
    drawer.current?.showModal()
    setDrawerOpen(true)
  }

  const account = session
    ? <NavLink className="site-header__action site-header__account" to="/account" aria-label="My account"><UserIcon /></NavLink>
    : <button type="button" className="site-header__action site-header__account" aria-label="Sign in" aria-haspopup="dialog" onClick={() => openSignIn()}><UserIcon /></button>
  const search = (
    <button ref={searchTrigger} type="button" className="site-header__action"
      aria-label="Search products" aria-expanded={searchOpen} aria-controls={searchOpen ? searchId : undefined} onClick={onToggleSearch}>
      <SearchIcon size={22} />
    </button>
  )

  return (
    <div className="site-header__bar header-width" onKeyDown={handleEscape}>
      {!checkout && !isDesktop && (
        <div className="site-header__mobile-actions">
          <button type="button" className="site-header__action" aria-label="Open menu"
            aria-haspopup="dialog" aria-expanded={drawerOpen} aria-controls={drawerId} onClick={openDrawer}>
            <MenuIcon size={22} />
          </button>
          {search}
        </div>
      )}
      <StoreLogo className="site-header__logo" />
      {checkout ? (
        <p className="site-header__secure"><LockIcon size={16} /> Secure checkout</p>
      ) : (
        <nav className="header-nav" aria-label="Main navigation">
          <ul className="header-nav__list">
            <li><NavLink to="/" end className="header-nav__link">Home</NavLink></li>
            <li><NavLink to="/shop" end className="header-nav__link">Shop</NavLink></li>
            {primary.map(({ to, label, children }) => (
              <li key={to} className="header-nav__group" data-header-disclosure={to} data-current={inSection(pathname, to)}>
                <NavLink to={to} end className="header-nav__link" onClick={closePanel}>{label}</NavLink>
                {children.length > 0 && (
                  <NavDropdown label={label} open={panel === to} onToggle={() => togglePanel(to)}>
                    <NavItems links={children} className="header-nav__item" onSelect={closePanel} />
                  </NavDropdown>
                )}
              </li>
            ))}
            <li className="header-nav__group header-nav__group--more" data-header-disclosure="more"
              data-current={moreLinks.some(({ to }) => inSection(pathname, to))}>
              <NavDropdown label="More" showLabel open={panel === 'more'} onToggle={() => togglePanel('more')}>
                <NavItems links={moreLinks} className="header-nav__item" onSelect={closePanel} />
                <li><a href="#contact" className="header-nav__item" onClick={closePanel}>Contact</a></li>
              </NavDropdown>
            </li>
          </ul>
        </nav>
      )}
      <div className="site-header__actions">
        {!checkout && isDesktop && <>{search}{account}</>}
        <NavLink to="/cart" className="site-header__action" aria-label={count > 0 ? `Cart, ${plural(count, 'item')}` : 'Cart, empty'}>
          <CartIcon />
          {count > 0 && <span className="site-header__badge" aria-hidden>{count > 99 ? '99+' : count}</span>}
        </NavLink>
      </div>
      {!checkout && (
        <CategoryDrawer ref={drawer} id={drawerId} pathname={pathname} categories={[...primary, ...extra]}
          signedIn={Boolean(session)} onClose={() => setDrawerOpen(false)} />
      )}
    </div>
  )
}

function NavDropdown({ label, showLabel = false, open, onToggle, children }: {
  label: string
  showLabel?: boolean
  open: boolean
  onToggle: () => void
  children: ReactNode
}) {
  const id = useId()
  return (
    <>
      <button type="button" className={showLabel ? 'header-nav__link header-nav__more' : 'header-nav__toggle'}
        aria-label={showLabel ? undefined : `${label} subcategories`} aria-expanded={open} aria-controls={id} onClick={onToggle}>
        {showLabel && label}
        <ChevronDown size={13} aria-hidden />
      </button>
      <ul id={id} className="header-nav__dropdown" inert={!open}>{children}</ul>
    </>
  )
}

function NavItems({ links, className, onSelect }: { links: LinkItem[]; className: string; onSelect: () => void }) {
  return links.map(({ to, label }) => (
    <li key={to}><NavLink to={to} className={className} onClick={onSelect}>{label}</NavLink></li>
  ))
}

function CategoryDrawer({ ref, id, pathname, categories, signedIn, onClose }: {
  ref: RefObject<HTMLDialogElement | null>
  id: string
  pathname: string
  categories: CategoryItem[]
  signedIn: boolean
  onClose: () => void
}) {
  const titleId = useId()
  const { openSignIn } = useSignIn()
  const [expanded, setExpanded] = useState<string | null>()
  const expandedCategory = expanded === undefined ? categories.find(({ to }) => inSection(pathname, to))?.to : expanded
  const close = () => ref.current?.close()

  return (
    <dialog ref={ref} id={id} className="menu-drawer" aria-labelledby={titleId} onClose={onClose}
      onClick={(event) => { if (event.target === event.currentTarget) close() }}>
      <div className="menu-drawer__panel">
        <div className="menu-drawer__head">
          <h2 id={titleId}>Menu</h2>
          <button type="button" className="site-header__action" aria-label="Close menu" onClick={close}><CloseIcon /></button>
        </div>
        <nav className="menu-drawer__body" aria-label="Mobile navigation">
          <ul className="menu-drawer__list">
            <li><NavLink to="/" end className="menu-drawer__link" onClick={close}>Home</NavLink></li>
            <li><NavLink to="/shop" end className="menu-drawer__link" onClick={close}>Shop</NavLink></li>
            {categories.map((item) => (
              <DrawerCategory key={item.to} item={item} pathname={pathname} expanded={expandedCategory === item.to}
                onToggle={() => setExpanded(expandedCategory === item.to ? null : item.to)} onSelect={close} />
            ))}
          </ul>
          <ul className="menu-drawer__list menu-drawer__secondary">
            <NavItems links={SECONDARY_LINKS} className="menu-drawer__link" onSelect={close} />
            <li><a href="#contact" className="menu-drawer__link" onClick={close}>Contact</a></li>
          </ul>
        </nav>
        <div className="menu-drawer__foot">
          {signedIn
            ? <Link to="/account" className="menu-drawer__link" onClick={close}><UserIcon size={20} /> My account</Link>
            : <button type="button" className="menu-drawer__link" aria-haspopup="dialog" onClick={() => { close(); openSignIn() }}><UserIcon size={20} /> Sign in</button>}
        </div>
      </div>
    </dialog>
  )
}

function DrawerCategory({ item, pathname, expanded, onToggle, onSelect }: {
  item: CategoryItem
  pathname: string
  expanded: boolean
  onToggle: () => void
  onSelect: () => void
}) {
  const id = useId()
  return (
    <li>
      <div className="menu-drawer__row" data-current={inSection(pathname, item.to)}>
        <NavLink to={item.to} end className="menu-drawer__link" onClick={onSelect}>{item.label}</NavLink>
        {item.children.length > 0 && (
          <button type="button" className="site-header__action menu-drawer__toggle" aria-expanded={expanded} aria-controls={id}
            aria-label={`${item.label} subcategories`} onClick={onToggle}><ChevronDown size={18} aria-hidden /></button>
        )}
      </div>
      {item.children.length > 0 && (
        <ul id={id} className="menu-drawer__list menu-drawer__subs" hidden={!expanded}>
          <NavItems links={item.children} className="menu-drawer__link" onSelect={onSelect} />
        </ul>
      )}
    </li>
  )
}
