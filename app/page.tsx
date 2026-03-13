"use client"

import { useState, useRef, useCallback, useEffect } from "react"
import { Header } from "@/components/banana-studio/header"
import { Hero } from "@/components/banana-studio/hero"
import { DemoSection } from "@/components/banana-studio/demo-section"
import { OutputPanel } from "@/components/banana-studio/output-panel"
import { HistoryPanel } from "@/components/banana-studio/history-panel"
import { WorkflowSection } from "@/components/banana-studio/workflow-section"
import { Footer } from "@/components/banana-studio/footer"
import { ErrorBoundary } from "@/components/banana-studio/error-boundary"
import type { AnalysisData } from "@/components/banana-studio/analysis-panel"
import type { GenerationSettings } from "@/components/banana-studio/prompt-panel"
import { motion } from "framer-motion"

type GenerationPhase = "idle" | "sending" | "applying" | "rendering" | "complete"

interface GenerateResponse {
  imageUrl: string
  promptUsed: string
  projectId: string | null
  analysisId: string | null
  generationId: string | null
  persisted: boolean
  storageProvider: string
}

interface GenerationRecord {
  id: string
  projectId: string
  analysisId: string | null
  promptUsed: string
  blobUrl: string
  createdAt: string
}

export default function BananaStudioPage() {
  const demoRef = useRef<HTMLElement>(null)
  
  // Generate a session ID for history tracking
  const [sessionId] = useState(() => {
    const stored = typeof window !== 'undefined' ? localStorage.getItem('nanobanana-session') : null
    if (stored) return stored
    const newId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 11)}`
    if (typeof window !== 'undefined') {
      localStorage.setItem('nanobanana-session', newId)
    }
    return newId
  })
  
  // State
  const [uploadedImage, setUploadedImage] = useState<string | null>(null)
  const [imageDataUrl, setImageDataUrl] = useState<string | null>(null)
  const [projectId, setProjectId] = useState<string | undefined>(undefined)
  const [analysisData, setAnalysisData] = useState<AnalysisData | null>(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [analyzeError, setAnalyzeError] = useState<string | null>(null)
  const [isGenerating, setIsGenerating] = useState(false)
  const [generationPhase, setGenerationPhase] = useState<GenerationPhase>("idle")
  const [generatedImage, setGeneratedImage] = useState<string | null>(null)
  const [currentSettings, setCurrentSettings] = useState<GenerationSettings | null>(null)
  const [currentPrompt, setCurrentPrompt] = useState("")
  const [generateError, setGenerateError] = useState<string | null>(null)

  const scrollToDemo = useCallback(() => {
    demoRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [])

  const analyzeImage = useCallback(async (dataUrl: string, projId?: string) => {
    setIsAnalyzing(true)
    setAnalyzeError(null)

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: dataUrl,
          projectId: projId,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Analysis failed' }))
        throw new Error(errorData.error || 'Analysis failed')
      }

      const data = await response.json()

      if (data.summary_prompt) {
        setAnalysisData(data as AnalysisData)
      } else {
        throw new Error('Invalid response from analysis endpoint')
      }
    } catch (error) {
      console.error('Analysis error:', error)
      const errorMessage = error instanceof Error ? error.message : 'Failed to analyze image'
      setAnalyzeError(errorMessage)
    } finally {
      setIsAnalyzing(false)
    }
  }, [])

  const handleImageUpload = useCallback((imageUrl: string, dataUrl: string, projId?: string) => {
    setUploadedImage(imageUrl)
    setImageDataUrl(dataUrl)
    setAnalysisData(null)
    setGeneratedImage(null)
    setAnalyzeError(null)
    setGenerateError(null)

    // Start analysis using the base64 data URL
    analyzeImage(dataUrl, projId)
  }, [analyzeImage])

  const handleClearImage = useCallback(() => {
    setUploadedImage(null)
    setImageDataUrl(null)
    setProjectId(undefined)
    setAnalysisData(null)
    setGeneratedImage(null)
    setCurrentSettings(null)
    setCurrentPrompt("")
    setGenerationPhase("idle")
    setAnalyzeError(null)
    setGenerateError(null)
  }, [])

  const generateImage = useCallback(async (prompt: string, settings: GenerationSettings) => {
    if (!imageDataUrl) {
      setGenerateError('No image uploaded')
      return
    }

    setIsGenerating(true)
    setCurrentPrompt(prompt)
    setCurrentSettings(settings)
    setGenerateError(null)
    setGenerationPhase("sending")

    try {
      setGenerationPhase("applying")

      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: imageDataUrl,
          prompt,
          analysis: analysisData,
        }),
      })

      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: 'Generation failed' }))
        throw new Error(errorData.error || 'Generation failed')
      }

      const data: GenerateResponse = await response.json()

      setGenerationPhase("rendering")

      if (data.imageUrl) {
        setGeneratedImage(data.imageUrl)
      } else {
        throw new Error('No image in response')
      }

      setGenerationPhase("complete")
    } catch (error) {
      console.error('Generate error:', error)
      const errorMessage = error instanceof Error ? error.message : 'Failed to generate image'
      setGenerateError(errorMessage)
      setGenerationPhase("idle")
    } finally {
      setIsGenerating(false)
    }
  }, [imageDataUrl, analysisData])

  const handleGenerate = useCallback((prompt: string, settings: GenerationSettings) => {
    // Use the real API instead of simulation
    generateImage(prompt, settings)
  }, [generateImage])

  const handleSelectHistoryGeneration = useCallback((generation: GenerationRecord) => {
    setGeneratedImage(generation.blobUrl)
    setCurrentPrompt(generation.promptUsed)
    setGenerationPhase("complete")
  }, [])

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <Hero onUploadClick={scrollToDemo} />
        
        <DemoSection
          uploadedImage={uploadedImage}
          imageDataUrl={imageDataUrl}
          onImageUpload={handleImageUpload}
          onClearImage={handleClearImage}
          analysisData={analysisData}
          isAnalyzing={isAnalyzing}
          analyzeError={analyzeError}
          onGenerate={handleGenerate}
          isGenerating={isGenerating}
          generateError={generateError}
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
                  <ErrorBoundary>
                    <OutputPanel
                      originalImage={uploadedImage}
                      generatedImage={generatedImage}
                      isGenerating={isGenerating}
                      generationPhase={generationPhase}
                      settings={currentSettings}
                      prompt={currentPrompt}
                    />
                  </ErrorBoundary>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* History Section */}
        <section className="pb-24 relative">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ duration: 0.6 }}
            >
              <div className="relative">
                <div className="absolute -inset-1 bg-gradient-to-r from-primary/10 via-accent/10 to-primary/10 rounded-3xl blur-lg opacity-30" />
                <div className="relative bg-card/60 backdrop-blur-xl border border-border/30 rounded-3xl p-6 shadow-xl">
                  <ErrorBoundary>
                    <HistoryPanel
                      sessionId={sessionId}
                      onSelectGeneration={handleSelectHistoryGeneration}
                      currentProjectId={projectId}
                    />
                  </ErrorBoundary>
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
