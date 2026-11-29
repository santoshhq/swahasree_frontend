import { Award } from 'lucide-react'

/**
 * The gold "Best seller" tag on products the admin marked as best sellers: a light sweep runs
 * across it every few seconds and the medal gives a small nod. `size="lg"` is the product page's.
 */
export function BestSellerTag({ size = 'sm', className = '' }: { size?: 'sm' | 'lg'; className?: string }) {
  return (
    <span className={`bestseller-tag bestseller-tag--${size} ${className}`}>
      <Award size={size === 'lg' ? 15 : 13} strokeWidth={2.4} aria-hidden className="bestseller-tag__icon" />
      <span>Best seller</span>
    </span>
  )
}
