import { useEffect } from 'react'
import BackgroundFX from './components/layout/BackgroundFX'
import Navbar from './components/layout/Navbar'
import Footer from './components/layout/Footer'
import Hero from './components/sections/Hero'
import Capabilities from './components/sections/Capabilities'
import Features from './components/sections/Features'
import HowItWorks from './components/sections/HowItWorks'
import Demo from './components/sections/Demo'
import UseCases from './components/sections/UseCases'
import FAQ from './components/sections/FAQ'
import CTA from './components/sections/CTA'

export default function Landing() {
  useEffect(() => {
    const root = document.documentElement
    const hadDark = root.classList.contains('app-dark')
    root.classList.remove('app-dark') // the landing page has its own dark design
    root.style.scrollBehavior = 'smooth'
    return () => { root.style.scrollBehavior = ''; if (hadDark) root.classList.add('app-dark') }
  }, [])
  return (
    <div className="landing isolate relative min-h-screen overflow-hidden bg-slate-950 font-landing text-white">
      <BackgroundFX />
      <Navbar />
      <main className="relative z-10">
        <Hero />
        <Capabilities />
        <Features />
        <HowItWorks />
        <Demo />
        <UseCases />
        <FAQ />
        <CTA />
      </main>
      <Footer />
    </div>
  )
}
