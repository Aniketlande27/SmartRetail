import { Link } from 'react-router-dom'
import Container from './Container'

const links = [
  { label: 'FAQ', to: '/faq' },
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Log in', to: '/login' },
  { label: 'Sign up', to: '/signup' },
]

export default function Footer() {
  return (
    <footer className="border-t border-white/10 bg-slate-950/80">
      <Container className="flex flex-col gap-8 py-12">
        <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
          <div>
            <h3 className="text-lg font-semibold">Smart Retail</h3>
            <p className="mt-2 max-w-md text-sm text-white/60">
              Inventory, billing and customer ordering for small and medium retail shops in India.
            </p>
          </div>
          <nav aria-label="Footer" className="flex flex-wrap gap-4">
            {links.map((link) => (
              <Link key={link.label} to={link.to} className="text-sm text-white/70 hover:text-white">
                {link.label}
              </Link>
            ))}
          </nav>
        </div>
        <p className="border-t border-white/10 pt-6 text-xs text-white/50">© 2026 Smart Retail. All rights reserved.</p>
      </Container>
    </footer>
  )
}
