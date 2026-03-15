"use client"

import { useState } from "react"
import { motion, AnimatePresence } from "framer-motion"
import { ChevronDown } from "lucide-react"
import { RefreshCw, AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { UploadPanel } from "./upload-panel"
import { AnalysisPanel, type AnalysisData } from "./analysis-panel"
import { PromptPanel, type GenerationSettings } from "./prompt-panel"
import { ErrorBoundary } from "./error-boundary"

interface DemoSectionProps {
  uploadedImage: string | null
  imageDataUrl: string | null
  onImageUpload: (url: string, dataUrl: string, projectId?: string, dimensions?: { width: number; height: number }) => void
  onClearImage: () => void
  analysisData: AnalysisData | null
  isAnalyzing: boolean
  analyzeError?: string | null
  onGenerate: (prompt: string, settings: GenerationSettings) => void
  isGenerating: boolean
  generateError?: string | null
  demoRef: React.RefObject<HTMLElement | null>
  promptRef?: React.RefObject<HTMLDivElement | null>
}

export function DemoSection({
  uploadedImage,
  imageDataUrl,
  onImageUpload,
  onClearImage,
  analysisData,
  isAnalyzing,
  analyzeError,
  onGenerate,
  isGenerating,
  generateError,
  demoRef,
  promptRef,
}: DemoSectionProps) {
  // Local retry handlers
  const [retryKey, setRetryKey] = useState(0)

  const handleUploadRetry = () => {
    setRetryKey((k) => k + 1)
    onClearImage()
  }

  const handleAnalyzeRetry = () => {
    if (uploadedImage && imageDataUrl) {
      onImageUpload(uploadedImage, imageDataUrl)
    }
  }

  const handleGenerateRetry = () => {
    // Re-trigger generation with last settings would require storing them
    // For now, user can click generate again
  }

  return (
    <section id="demo" ref={demoRef} className="py-24 relative">
      {/* Background effects */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-[800px] h-[800px] bg-primary/5 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6 }}
          className="text-center mb-12"
        >
          <h2 className="text-3xl sm:text-4xl font-bold text-foreground">
            Try the Demo
          </h2>
          <p className="mt-4 text-muted-foreground max-w-2xl mx-auto">
            Experience the full workflow: upload, analyze, customize, and generate
          </p>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true }}
          transition={{ duration: 0.6, delay: 0.2 }}
          className="space-y-6"
        >
          {/* Upload + Analysis row */}
          <div className="relative">
            <div className="absolute -inset-1 bg-gradient-to-r from-primary/30 via-accent/30 to-primary/30 rounded-3xl blur-lg opacity-50" />

            <div className="relative bg-card/80 backdrop-blur-xl border border-border/50 rounded-3xl p-6 shadow-2xl">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                {/* Upload Panel */}
                <div className="p-4 bg-muted/20 rounded-2xl border border-border/30 min-h-[400px]">
                  <ErrorBoundary
                    fallback={
                      <div className="h-full flex flex-col items-center justify-center text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 border border-destructive/20 mb-4">
                          <AlertTriangle className="h-6 w-6 text-destructive" />
                        </div>
                        <p className="text-sm font-medium text-destructive mb-2">
                          Upload failed
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleUploadRetry}
                          className="gap-2"
                        >
                          <RefreshCw className="h-4 w-4" />
                          Try again
                        </Button>
                      </div>
                    }
                  >
                    <UploadPanel
                      key={retryKey}
                      onImageUpload={onImageUpload}
                      uploadedImage={uploadedImage}
                      onClear={onClearImage}
                      isAnalyzing={isAnalyzing}
                    />
                  </ErrorBoundary>
                </div>

                {/* Analysis Panel */}
                <div className="p-4 bg-muted/20 rounded-2xl border border-border/30 min-h-[400px] max-h-[700px] overflow-hidden">
                  <ErrorBoundary
                    fallback={
                      <div className="h-full flex flex-col items-center justify-center text-center">
                        <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 border border-destructive/20 mb-4">
                          <AlertTriangle className="h-6 w-6 text-destructive" />
                        </div>
                        <p className="text-sm font-medium text-destructive mb-2">
                          Analysis failed
                        </p>
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={handleAnalyzeRetry}
                          className="gap-2"
                        >
                          <RefreshCw className="h-4 w-4" />
                          Retry
                        </Button>
                      </div>
                    }
                  >
                    <AnalysisPanel
                      analysisData={analysisData}
                      isAnalyzing={isAnalyzing}
                      error={analyzeError}
                    />
                  </ErrorBoundary>
                </div>
              </div>
            </div>
          </div>

          {/* Flashing scroll-to-prompt arrow */}
          <AnimatePresence>
            {analysisData && (
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                className="flex justify-center py-4"
              >
                <button
                  onClick={() => promptRef?.current?.scrollIntoView({ behavior: "smooth", block: "start" })}
                  className="group flex flex-col items-center gap-1 text-primary/80 hover:text-primary transition-colors"
                >
                  <span className="text-xs font-medium tracking-wide uppercase">Customize & Generate</span>
                  <motion.div
                    animate={{ y: [0, 6, 0] }}
                    transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
                  >
                    <ChevronDown className="h-6 w-6" />
                  </motion.div>
                </button>
              </motion.div>
            )}
          </AnimatePresence>

          {/* Prompt Controls — full width below */}
          <div className="relative" ref={promptRef}>
            <div className="absolute -inset-1 bg-gradient-to-r from-accent/20 via-primary/20 to-accent/20 rounded-3xl blur-lg opacity-40" />

            <div className="relative bg-card/80 backdrop-blur-xl border border-border/50 rounded-3xl p-6 shadow-2xl">
              <ErrorBoundary
                fallback={
                  <div className="h-full flex flex-col items-center justify-center text-center py-8">
                    <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-destructive/10 border border-destructive/20 mb-4">
                      <AlertTriangle className="h-6 w-6 text-destructive" />
                    </div>
                    <p className="text-sm font-medium text-destructive mb-2">
                      Generation failed
                    </p>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={handleGenerateRetry}
                      className="gap-2"
                    >
                      <RefreshCw className="h-4 w-4" />
                      Try again
                    </Button>
                  </div>
                }
              >
                <PromptPanel
                  analysisData={analysisData}
                  hasImage={Boolean(uploadedImage)}
                  onGenerate={onGenerate}
                  isGenerating={isGenerating}
                  error={generateError}
                />
              </ErrorBoundary>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
