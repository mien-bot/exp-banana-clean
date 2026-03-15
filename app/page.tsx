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
  const promptRef = useRef<HTMLDivElement>(null)
  const outputRef = useRef<HTMLElement>(null)
  const projectPromiseRef = useRef<Promise<string | undefined> | null>(null)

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
  const [historyKey, setHistoryKey] = useState(0)
  const [accessCode, setAccessCode] = useState(() => {
    return typeof window !== 'undefined' ? localStorage.getItem('nanobanana-access-code') ?? '' : ''
  })

  const scrollToDemo = useCallback(() => {
    demoRef.current?.scrollIntoView({ behavior: "smooth" })
  }, [])

  const createProjectForSession = useCallback(async (): Promise<string | undefined> => {
    try {
      const response = await fetch('/api/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId, title: 'Untitled Project' }),
      })
      if (response.ok) {
        const data = await response.json()
        return data.project?.id
      }
    } catch (err) {
      console.error('Project creation failed:', err)
    }
    return undefined
  }, [sessionId])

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
          sessionId,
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
  }, [sessionId])

  const handleImageUpload = useCallback(async (imageUrl: string, dataUrl: string, projId?: string, dimensions?: { width: number; height: number }) => {
    setUploadedImage(imageUrl)
    setImageDataUrl(dataUrl)
    setAnalysisData(null)
    setGeneratedImage(null)
    setAnalyzeError(null)
    setGenerateError(null)

    // Start analysis immediately — don't wait for project creation
    analyzeImage(dataUrl, projId)

    // Create project in parallel so it's ready by the time user generates
    if (!projId) {
      const promise = createProjectForSession().then((newId) => {
        if (newId) setProjectId(newId)
        return newId
      })
      projectPromiseRef.current = promise
    } else {
      setProjectId(projId)
      projectPromiseRef.current = Promise.resolve(projId)
    }
  }, [analyzeImage, createProjectForSession])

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
      // Ensure project is created before generating (await the in-flight promise)
      let resolvedProjectId = projectId
      if (!resolvedProjectId && projectPromiseRef.current) {
        resolvedProjectId = await projectPromiseRef.current
      }

      setGenerationPhase("applying")

      const response = await fetch('/api/generate', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          image: imageDataUrl,
          prompt,
          ...(analysisData ? { analysis: analysisData } : {}),
          projectId: resolvedProjectId,
          sessionId,
          ...(accessCode ? { accessCode } : {}),
          settings: {
            elementOverrides: settings.elementOverrides,
            stylizationStrength: settings.stylizationStrength,
            materialRealism: settings.materialRealism,
            promptAdherence: settings.promptAdherence,
            preserveGeometry: settings.preserveGeometry,
            preserveView: settings.preserveView,
            stylePreset: settings.style,
          },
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

      // Refresh history after successful generation
      setHistoryKey((k) => k + 1)
    } catch (error) {
      console.error('Generate error:', error)
      const errorMessage = error instanceof Error ? error.message : 'Failed to generate image'
      setGenerateError(errorMessage)
      setGenerationPhase("idle")
    } finally {
      setIsGenerating(false)
    }
  }, [imageDataUrl, analysisData, projectId, sessionId, accessCode])

  const handleGenerate = useCallback((prompt: string, settings: GenerationSettings) => {
    generateImage(prompt, settings)
  }, [generateImage])

  const handleSelectHistoryGeneration = useCallback((generation: GenerationRecord) => {
    setGeneratedImage(generation.blobUrl)
    setCurrentPrompt(generation.promptUsed)
    setGenerationPhase("complete")
  }, [])


  // Auto-scroll to output section when generation starts
  useEffect(() => {
    if (isGenerating && outputRef.current) {
      setTimeout(() => {
        outputRef.current?.scrollIntoView({ behavior: "smooth", block: "start" })
      }, 300)
    }
  }, [isGenerating])

  return (
    <div className="min-h-screen bg-background">
      <Header />
      <main>
        <Hero onUploadClick={scrollToDemo} />

        <WorkflowSection />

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
          promptRef={promptRef}
        />

        {/* Output Section — inline */}
        {(isGenerating || generatedImage) && (
          <section ref={outputRef} className="py-12 relative">
            <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
              <motion.div
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.5 }}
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
        )}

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
                      key={historyKey}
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
      </main>

      {/* Access Code */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 pb-4">
        <div className="flex items-center gap-2 justify-end">
          <input
            type="password"
            placeholder="Access code"
            value={accessCode}
            onChange={(e) => {
              const val = e.target.value
              setAccessCode(val)
              localStorage.setItem('nanobanana-access-code', val)
            }}
            className="w-32 px-2 py-1 text-xs rounded border border-border/30 bg-muted/20 text-muted-foreground placeholder:text-muted-foreground/50 focus:outline-none focus:ring-1 focus:ring-primary/30"
          />
        </div>
      </div>

      <Footer />
    </div>
  )
}
