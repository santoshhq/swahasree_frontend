import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { titleCase } from '../../lib/display'
import { plural } from '../../lib/format'
import { ChevronIcon } from '../Icons'
import { ProductImage } from '../ui'
import { categoryLink, type HomeCategory } from './catalog'

// A big photo with a white caption: the name in bold and a short line under it.
function CategoryCard({ entry, productImage }: { entry: HomeCategory; productImage?: string }) {
  const { category, image, tagline } = entry
  const name = titleCase(category.category_name)
  const count = category.product_count
  return (
    <li className="home-category-card">
      <Link to={categoryLink(category)} aria-label={count ? `${name}, ${plural(count, 'product')}` : name}>
        <span className="home-category-card__media">
          {/* The kitchen photo first: the category's own picture often has its name written on it. */}
          <ProductImage className="home-category-card__image" alt="" src={image || category.image_url || productImage} />
        </span>
        <span className="home-category-card__caption">
          <span className="home-category-card__name">{name}</span>
          <span className="home-category-card__tagline">{tagline ?? plural(count, 'product')}</span>
        </span>
      </Link>
    </li>
  )
}

/**
 * Shop by Category: a full-width coloured band with a bold heading and large photo cards. Four sit
 * side by side on a laptop; narrower screens slide them sideways, with arrows where there's a mouse.
 */
export function CategoryCircles({ entries, productImages }: { entries: HomeCategory[]; productImages: Map<string, string> }) {
  const track = useRef<HTMLUListElement>(null)
  const [ends, setEnds] = useState({ start: true, end: true })

  useEffect(() => {
    const el = track.current
    if (!el) return
    const update = () => setEnds({ start: el.scrollLeft <= 2, end: el.scrollLeft + el.clientWidth >= el.scrollWidth - 2 })
    update()
    el.addEventListener('scroll', update, { passive: true })
    const observer = new ResizeObserver(update)
    observer.observe(el)
    return () => {
      el.removeEventListener('scroll', update)
      observer.disconnect()
    }
  }, [entries.length])

  if (entries.length === 0) return null

  const move = (direction: 1 | -1) => {
    const el = track.current
    if (!el) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    el.scrollBy({ left: direction * el.clientWidth * 0.8, behavior: reduce ? 'auto' : 'smooth' })
  }

  return (
    <section className="home-section home-categories" aria-labelledby="shop-by-category">
      <div className="container">
        <h2 id="shop-by-category" className="home-categories__title">Shop by Category</h2>
        <div className="home-categories__rail">
          <ul ref={track} className="home-categories__grid">
            {entries.map((entry) => (
              <CategoryCard key={entry.category.category_id} entry={entry} productImage={productImages.get(entry.category.category_id)} />
            ))}
          </ul>
          {!(ends.start && ends.end) && (
            <>
              <button type="button" className="home-categories__arrow home-categories__arrow--back" onClick={() => move(-1)} disabled={ends.start} aria-label="Previous categories">
                <ChevronIcon size={20} />
              </button>
              <button type="button" className="home-categories__arrow" onClick={() => move(1)} disabled={ends.end} aria-label="More categories">
                <ChevronIcon size={20} />
              </button>
            </>
          )}
        </div>
      </div>
    </section>
  )
}
