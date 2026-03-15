"use client"

import { motion } from "framer-motion"
import { ArrowRight, Sparkles } from "lucide-react"
import { Button } from "@/components/ui/button"

interface HeroProps {
  onUploadClick: () => void
}

export function Hero({ onUploadClick }: HeroProps) {
  return (
    <section className="relative min-h-screen flex items-center justify-center overflow-hidden pt-16">
      {/* Animated background */}
      <div className="absolute inset-0 overflow-hidden">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-primary/10 rounded-full blur-3xl animate-pulse" />
        <div className="absolute bottom-1/4 right-1/4 w-80 h-80 bg-accent/10 rounded-full blur-3xl animate-pulse delay-1000" />
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-3xl" />
        {/* Grid pattern */}
        <div 
          className="absolute inset-0 opacity-[0.03]"
          style={{
            backgroundImage: `linear-gradient(rgba(255,255,255,0.1) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.1) 1px, transparent 1px)`,
            backgroundSize: '50px 50px'
          }}
        />
      </div>

      <div className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 lg:px-8 text-center">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="mb-6"
        >
          <span className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-primary/10 border border-primary/20 text-primary text-sm font-medium">
            <Sparkles className="h-4 w-4" />
            Powered by Nano Banana AI
          </span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.1 }}
          className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl font-bold tracking-tight text-balance"
        >
          <span className="text-foreground">Transform Images with</span>
          <br />
          <span className="bg-gradient-to-r from-primary via-accent to-primary bg-clip-text text-transparent">
            Structured AI Editing
          </span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="mt-6 text-lg sm:text-xl text-muted-foreground max-w-2xl mx-auto text-pretty"
        >
          Upload an image, let AI analyze it into editable visual properties, 
          then guide the transformation with prompts and structured controls.
        </motion.p>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, delay: 0.3 }}
          className="mt-10 flex flex-col sm:flex-row items-center justify-center gap-4"
        >
          <Button
            size="lg"
            onClick={onUploadClick}
            className="bg-primary text-primary-foreground hover:bg-primary/90 shadow-lg shadow-primary/25 px-8 h-12 text-base"
          >
            Upload Image
            <ArrowRight className="ml-2 h-4 w-4" />
          </Button>
          <Button
            size="lg"
            variant="outline"
            className="border-border/50 bg-card/50 backdrop-blur-sm hover:bg-card/80 hover:text-yellow-400 h-12 text-base transition-colors"
            asChild
          >
            <a href="#workflow">View Workflow</a>
          </Button>
        </motion.div>

        {/* Hero visual */}
        <motion.div
          initial={{ opacity: 0, y: 40 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.8, delay: 0.5 }}
          className="mt-16 relative"
        >
          <div className="relative mx-auto max-w-4xl">
            {/* Glowing border effect */}
            <div className="absolute -inset-1 bg-gradient-to-r from-primary/50 via-accent/50 to-primary/50 rounded-2xl blur-lg opacity-50" />
            
            {/* Main card */}
            <div className="relative bg-card/80 backdrop-blur-xl border border-border/50 rounded-2xl p-6 shadow-2xl">
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {/* Before image */}
                <div className="relative aspect-[4/3] rounded-lg overflow-hidden bg-muted/50 transition-all duration-300 hover:scale-[1.03] hover:shadow-xl hover:shadow-primary/10 cursor-pointer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/sample-before.jpg"
                    alt="Original architectural render"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2 left-2 px-2 py-1 bg-background/80 backdrop-blur-sm rounded text-xs font-medium">
                    Before
                  </div>
                </div>

                {/* JSON Analysis */}
                <div className="relative rounded-lg overflow-hidden bg-muted/30 p-3 font-mono text-xs text-muted-foreground transition-all duration-300 hover:scale-[1.03] hover:shadow-xl hover:shadow-accent/10 cursor-pointer">
                  <div className="space-y-1">
                    <div><span className="text-primary">{'{'}</span></div>
                    <div className="pl-3"><span className="text-accent">{'"building_type"'}</span>: <span className="text-foreground/70">{'"commercial complex"'}</span>,</div>
                    <div className="pl-3"><span className="text-accent">{'"lighting"'}</span>: <span className="text-foreground/70">{'"overcast daylight"'}</span>,</div>
                    <div className="pl-3"><span className="text-accent">{'"materials"'}</span>: <span className="text-foreground/70">{'"glass, timber, stone"'}</span>,</div>
                    <div className="pl-3"><span className="text-accent">{'"camera_angle"'}</span>: <span className="text-foreground/70">{'"aerial perspective"'}</span>,</div>
                    <div className="pl-3 text-muted-foreground/50">...</div>
                    <div><span className="text-primary">{'}'}</span></div>
                  </div>
                  <div className="absolute bottom-2 left-2 px-2 py-1 bg-background/80 backdrop-blur-sm rounded text-xs font-medium text-foreground">
                    AI Analysis
                  </div>
                </div>

                {/* After image */}
                <div className="relative aspect-[4/3] rounded-lg overflow-hidden transition-all duration-300 hover:scale-[1.03] hover:shadow-xl hover:shadow-primary/10 cursor-pointer">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/sample-after.png"
                    alt="Transformed architectural render"
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute bottom-2 left-2 px-2 py-1 bg-background/80 backdrop-blur-sm rounded text-xs font-medium">
                    After
                  </div>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
