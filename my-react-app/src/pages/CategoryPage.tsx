import { Link, NavLink, useParams } from 'react-router'
import { ProductListing } from '../components/ProductListing'
import { ErrorState, Loading } from '../components/ui'
import { ApiError, getCategoryProducts, getSubCategoryProducts } from '../lib/api'
import { breadcrumbs, titleCase, usePageMeta } from '../lib/seo'
import type { Category, ListingQuery } from '../lib/types'
import { useFetch } from '../lib/useFetch'
import { NotFoundPage } from './NotFoundPage'

// Handles both /category/:categoryId and /category/:categoryId/:subCategory.
export function CategoryPage() {
  const { categoryId = '', subCategory } = useParams()
  // The category block (name, sub-categories) comes with any product request; one small call gets it.
  const head = useFetch((signal) => getCategoryProducts(categoryId, { limit: 1 }, signal), `cat-head|${categoryId}`)
  const named = head.data?.category
  const name = named && titleCase(subCategory ?? named.category_name)
  const categoryPath = `/category/${encodeURIComponent(categoryId)}`
  usePageMeta(named && name ? {
    title: `Buy ${name} Online`,
    description: `Shop ${name.toLowerCase()} online at Swahasree Foods. Explore pack sizes and prices from the Swahasree Foods pantry.`,
    jsonLd: {
      '@context': 'https://schema.org',
      ...breadcrumbs([
        { name: titleCase(named.category_name), path: categoryPath },
        ...(subCategory ? [{ name: subCategory, path: `${categoryPath}/${encodeURIComponent(subCategory)}` }] : []),
      ]),
    },
  } : null)

  if (head.loading && !head.data) return <div className="container page"><Loading /></div>
  if (head.error) {
    return head.error instanceof ApiError && head.error.status === 404
      ? <NotFoundPage />
      : <div className="container page"><ErrorState message={head.error.message} onRetry={head.reload} /></div>
  }
  const category: Category | undefined = head.data?.category
  if (!category) return null

  const load = (q: ListingQuery, signal: AbortSignal) =>
    subCategory ? getSubCategoryProducts(categoryId, subCategory, q, signal) : getCategoryProducts(categoryId, q, signal)

  // Written the same way as in the header's category bar.
  const categoryName = titleCase(category.category_name)
  const subName = subCategory && titleCase(subCategory)

  return (
    <div className="container page">
      <nav className="breadcrumbs" aria-label="Breadcrumb">
        <Link to="/">Home</Link>
        <span aria-hidden>/</span>
        {subName ? <Link to={`/category/${categoryId}`}>{categoryName}</Link> : <span aria-current="page">{categoryName}</span>}
        {subName && <><span aria-hidden>/</span><span aria-current="page">{subName}</span></>}
      </nav>
      <header className="page-head category-page-head">
        <h1>{subName ?? categoryName}</h1>
      </header>

      {category.sub_categories.length > 0 && (
        <nav className="chips" aria-label={`${categoryName} sub-categories`}>
          <NavLink to={`/category/${categoryId}`} end className="chip">
            All {categoryName.toLowerCase()} <span className="chip__count">{category.product_count}</span>
          </NavLink>
          {category.sub_categories.map((s) => (
            <NavLink key={s.name} to={`/category/${categoryId}/${encodeURIComponent(s.name)}`} className="chip">
              {titleCase(s.name)} <span className="chip__count">{s.product_count}</span>
            </NavLink>
          ))}
        </nav>
      )}

      {/* key: switching sub-category resets the listing's local filter inputs. */}
      <ProductListing
        key={`${categoryId}|${subCategory ?? ''}`}
        load={load}
        cacheKey={`cat|${categoryId}|${subCategory ?? ''}`}
        emptyTitle="No products found"
      />
    </div>
  )
}
