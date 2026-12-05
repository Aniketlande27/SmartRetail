import { Play } from 'lucide-react'
import Container from '../layout/Container'
import SectionHeading from '../ui/SectionHeading'
import Reveal from '../ui/Reveal'
import Button from '../ui/Button'
import { demoCards } from '../../data/content'

export default function Demo() {
  return (
    <section id="demo" className="py-20">
      <Container className="space-y-12">
        <SectionHeading
          eyebrow="Preview"
          title="A look at your dashboard"
          description="Sample data only. Your own numbers appear once you add products and bills."
        />
        <div className="grid gap-6 lg:grid-cols-[1.5fr_1fr]">
          <Reveal>
            <div className="glass relative overflow-hidden rounded-3xl border border-white/10 p-8">
              <div className="absolute inset-0 bg-gradient-to-br from-cyan-500/10 via-transparent to-purple-500/20" />
              <div className="relative space-y-6">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.3em] text-white/40">Dashboard</p>
                    <h3 className="text-2xl font-semibold">Today at the shop</h3>
                  </div>
                  <span className="rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs text-white/70">Sample data</span>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-white/40">Bills today</p>
                    <p className="mt-3 text-3xl font-semibold">38</p>
                    <p className="text-xs text-white/50">Sample figure</p>
                  </div>
                  <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
                    <p className="text-xs uppercase tracking-[0.2em] text-white/40">Sales</p>
                    <p className="mt-3 text-3xl font-semibold">₹12,480</p>
                    <p className="text-xs text-white/50">Sample figure</p>
                  </div>
                </div>
                <div className="rounded-2xl border border-white/10 bg-slate-950/70 p-4">
                  <p className="text-xs uppercase tracking-[0.2em] text-white/40">Order flow</p>
                  <div className="mt-4 grid gap-3">
                    {['Customer scans QR', 'Cart and offer', 'Payment', 'You approve'].map((step, index) => (
                      <div key={step} className="flex items-center gap-3 text-sm text-white/70">
                        <span
                          className="h-2 w-2 rounded-full bg-cyan-400"
                          style={{ opacity: 0.4 + index * 0.15 }}
                        />
                        {step}
                        <span className="ml-auto text-xs text-white/40">Step {index + 1}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </Reveal>
          <div className="grid gap-6">
            {demoCards.map((card, index) => (
              <Reveal key={card.title} delay={index * 0.05}>
                <div className="glass rounded-3xl border border-white/10 p-6">
                  <h4 className="text-lg font-semibold">{card.title}</h4>
                  <p className="mt-2 text-sm text-white/65">{card.description}</p>
                  
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </Container>
    </section>
  )
}
