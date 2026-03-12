"use client"

import { useState, useRef, useCallback } from "react"
import { Header } from "@/components/banana-studio/header"
import { Hero } from "@/components/banana-studio/hero"
import { DemoSection } from "@/components/banana-studio/demo-section"
import { OutputPanel } from "@/components/banana-studio/output-panel"
import { WorkflowSection } from "@/components/banana-studio/workflow-section"
import { Footer } from "@/components/banana-studio/footer"
import type { AnalysisData } from "@/components/banana-studio/analysis-panel"
import type { GenerationSettings } from "@/components/banana-studio/prompt-panel"
import { motion } from "framer-motion"

// Mock analysis data
const mockAnalysisData: AnalysisData = {
  subject: "modern living room",
  environment: "interior residential space",
  lighting: "soft natural daylight from left side windows",
  materials: ["oak wood", "white plaster", "linen fabric", "matte black steel"],
  composition: "wide-angle centered composition",
  camera_angle: "eye level",
  depth: "medium depth",
  dominant_colors: ["warm white", "beige", "light oak", "charcoal"],
  texture: "clean, soft, minimal",
  mood: "calm, upscale, contemporary",
  style_reference: "high-end editorial interior photography",
  editable_regions: ["floor finish", "sofa fabric", "wall art", "lighting fixtures"],
  preservation_notes: ["maintain room geometry", "preserve window placement", "keep furniture layout generally consistent"],
}

type GenerationPhase = "idle" | "sending" | "applying" | "rendering" | "complete"

export default function BananaStudioPage() {
  const demoRef = useRef<HTMLElement>(null)
  
  // State
  const [uploadedImage, setUploadedImage] = useState<string | null>(null)
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationPhase, setGenerationPhase] = useState<GenerationPhase>("idle")
  const [generatedImage, setGeneratedImage] = useState<string | null>(null)
  const [currentSettings, setCurrentSettings] = useState<GenerationSettings | null>(null)
  const [currentPrompt, setCurrentPrompt] = useState("")

  const scrollToDemo = useCallback(() => {
    demoRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [])

  const handleImageUpload = useCallback((imageUrl: string) => {
    setUploadedImage(imageUrl)
    setAnalysisData(null)
    setGeneratedImage(null)
    setIsAnalyzing(true)

    // Simulate analysis delay
    setTimeout(() => {
      setIsAnalyzing(false)
      setAnalysisData(mockAnalysisData)
    }, 2500)
  }, [])

  const handleClearImage = useCallback(() => {
    setUploadedImage(null)
    setAnalysisData(null)
    setGeneratedImage(null)
    setCurrentSettings(null)
    setCurrentPrompt("")
    setGenerationPhase("idle")
  }, [])

  const handleGenerate = useCallback((prompt: string, settings: GenerationSettings) => {
    setIsGenerating(true)
    setCurrentPrompt(prompt)
    setCurrentSettings(settings)
    setGenerationPhase("sending")

    // Simulate generation phases
    setTimeout(() => {
      setGenerationPhase("applying")
    }, 1500)

    setTimeout(() => {
      setGenerationPhase("rendering")
    }, 3000)

    setTimeout(() => {
      setGenerationPhase("complete")
      setIsGenerating(false)
      // Use a pre-generated transformed image for demo purposes
      // In a real app, this would be the API response
      setGeneratedImage("/sample-living-room-transformed.jpg")
    }, 4500)
  }, [uploadedImage])

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <Hero onUploadClick={scrollToDemo} />
        
        <DemoSection
          uploadedImage={uploadedImage}
          onImageUpload={handleImageUpload}
          onClearImage={handleClearImage}
          analysisData={analysisData}
          isAnalyzing={isAnalyzing}
          onGenerate={handleGenerate}
          isGenerating={isGenerating}
          demoRef={demoRef}
        />

        {/* Output Section */}
        <section className="pb-24 relative">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <div className="relative">
                <div className="absolute -inset-1 bg-gradient-to-r from-accent/20 via-primary/20 to-accent/20 rounded-3xl blur-lg opacity-50" />
                <div className="relative bg-card/80 backdrop-blur-xl border border-border/50 rounded-3xl p-6 shadow-2xl">
                  <OutputPanel
                    originalImage={uploadedImage}
                    generatedImage={generatedImage}
                    isGenerating={isGenerating}
                    generationPhase={generationPhase}
                    settings={currentSettings}
                    prompt={currentPrompt}
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        <WorkflowSection />
      </main>
      <Footer />
    </div>
  )
}
