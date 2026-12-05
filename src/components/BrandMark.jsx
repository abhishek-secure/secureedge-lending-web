import secureLogo from '../assets/secure-logo.png'

function BrandMark({ className = 'w-[140px]' }) {
  return <img alt="Secure Edge Fintech Pvt. Ltd." className={`h-auto object-contain ${className}`} src={secureLogo} />
}

export default BrandMark
