/**
 * Small "we accept" badges for paying online: UPI, Visa, Mastercard and RuPay, then
 * "Secured by Razorpay". Simple drawn marks in each brand's colours, so nothing loads from
 * another site. The list is read out once ("Pay with UPI, Visa, Mastercard, RuPay").
 */

const Upi = () => (
  <svg viewBox="0 0 48 20" role="img" aria-label="UPI">
    <text x="2" y="15.5" fontFamily="Arial, Helvetica, sans-serif" fontSize="15" fontWeight="800" fontStyle="italic" fill="#5f6368">UPI</text>
    <path d="M33 3l6 7-6 7z" fill="#f47920" />
    <path d="M39 3l6 7-6 7z" fill="#0a8f47" />
  </svg>
)

const Visa = () => (
  <svg viewBox="0 0 48 20" role="img" aria-label="Visa">
    <text x="24" y="16" textAnchor="middle" fontFamily="Arial, Helvetica, sans-serif" fontSize="17" fontWeight="900" fontStyle="italic" letterSpacing="0.5" fill="#1a1f71">VISA</text>
  </svg>
)

const Mastercard = () => (
  <svg viewBox="0 0 48 20" role="img" aria-label="Mastercard">
    <circle cx="19" cy="10" r="8.5" fill="#eb001b" />
    <circle cx="29" cy="10" r="8.5" fill="#f79e1b" />
    <path d="M24 3.1a8.5 8.5 0 0 1 0 13.8 8.5 8.5 0 0 1 0-13.8z" fill="#ff5f00" />
  </svg>
)

const RuPay = () => (
  <svg viewBox="0 0 48 20" role="img" aria-label="RuPay">
    <text x="0" y="14.5" fontFamily="Arial, Helvetica, sans-serif" fontSize="11.5" fontWeight="800" fontStyle="italic" fill="#1d3f8f">RuPay</text>
    <path d="M42 4l5.5 6-7 6z" fill="#f47920" />
    <path d="M40 6l4 4-5 4.5z" fill="#0a8f47" />
  </svg>
)

const MARKS = [Upi, Visa, Mastercard, RuPay]

export function PaymentMarks() {
  return (
    <div className="pay-marks">
      <ul className="pay-marks__list" aria-label="Pay with UPI, Visa, Mastercard and RuPay" role="list">
        {MARKS.map((Mark, i) => <li key={i} className="pay-marks__card"><Mark /></li>)}
      </ul>
      <p className="pay-marks__secure">
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true">
          <path d="M8 1l5.5 2v4.2c0 3.6-2.4 6.3-5.5 7.3-3.1-1-5.5-3.7-5.5-7.3V3z" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
          <path d="M5.5 8l1.8 1.8L10.7 6.4" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        Secured by
        <svg className="pay-marks__razorpay" viewBox="0 0 84 18" role="img" aria-label="Razorpay">
          <path d="M6 1h6.5L7 17H1.8l3.1-9.2L2.6 9.6z" fill="#3395ff" />
          <text x="15" y="14" fontFamily="Arial, Helvetica, sans-serif" fontSize="13.5" fontWeight="800" fontStyle="italic" fill="#0c2451">Razorpay</text>
        </svg>
      </p>
    </div>
  )
}
