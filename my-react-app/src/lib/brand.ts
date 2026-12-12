export const BRAND_NAME = 'Swahasree Foods'
export const BRAND_RED = '#da0203'
// ?v=: a new logo file under the same name, so browsers don't keep showing a cached old one.
export const BRAND_LOGO = '/brand/swahasree-logo-transparent.png?v=badge-2026'
export const BRAND_LOGO_SIZE = { width: 1200, height: 435 }
export const BRAND_MARK = '/favicon-96x96.png?v=red-gold'
export const SUPPORT_EMAIL = import.meta.env.VITE_SUPPORT_EMAIL?.trim() || 'info@swahasree.com'
export const SUPPORT_PHONE = import.meta.env.VITE_SUPPORT_PHONE?.trim() || ''
export const SUPPORT_PHONE_DISPLAY = SUPPORT_PHONE
export const INSTAGRAM_URL = import.meta.env.VITE_INSTAGRAM_URL?.trim() || 'https://www.instagram.com/swahasree_foods/'
export const FACEBOOK_URL = import.meta.env.VITE_FACEBOOK_URL?.trim()
export const YOUTUBE_URL = import.meta.env.VITE_YOUTUBE_URL?.trim()
const whatsappNumber = import.meta.env.VITE_WHATSAPP_NUMBER?.trim() || '+91 93922 39402'
export const WHATSAPP_DIGITS = whatsappNumber.replace(/\D/g, '')
export const WHATSAPP_URL = WHATSAPP_DIGITS ? `https://wa.me/${WHATSAPP_DIGITS}` : ''
export const WHATSAPP_DISPLAY = WHATSAPP_DIGITS ? `+${whatsappNumber.replace(/^\+/, '')}` : ''
