"use client"

import { useRef } from "react"
import { motion } from "framer-motion"
import { UploadPanel } from "./upload-panel"
import { AnalysisPanel, type AnalysisData } from "./analysis-panel"
import { PromptPanel, type GenerationSettings } from "./prompt-panel"

interface DemoSectionProps {
  uploadedImage: string | null
  onImageUpload: (url: string, projectId?: string) => void
  onClearImage: () => void
  analysisData: AnalysisData | null
  isAnalyzing: boolean
  analyzeError?: string | null
  onGenerate: (prompt: string, settings: GenerationSettings) => void
  isGenerating: boolean
  generateError?: string | null
  demoRef: React.RefObject<HTMLElement | null>
}

export function DemoSection({
  uploadedImage,
  onImageUpload,
  onClearImage,
  analysisData,
  isAnalyzing,
  analyzeError,
  onGenerate,
  isGenerating,
  generateError,
  demoRef,
}: DemoSectionProps) {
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
        >
          {/* Main workflow panels */}
          <div className="relative">
            {/* Glowing border effect */}
            <div className="absolute -inset-1 bg-gradient-to-r from-primary/30 via-accent/30 to-primary/30 rounded-3xl blur-lg opacity-50" />
            
            <div className="relative bg-card/80 backdrop-blur-xl border border-border/50 rounded-3xl p-6 shadow-2xl">
              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Upload Panel */}
                <div className="p-4 bg-muted/20 rounded-2xl border border-border/30 min-h-[400px]">
                  <UploadPanel
                    onImageUpload={onImageUpload}
                    uploadedImage={uploadedImage}
                    onClear={onClearImage}
                    isAnalyzing={isAnalyzing}
                  />
                </div>

                {/* Analysis Panel */}
                <div className="p-4 bg-muted/20 rounded-2xl border border-border/30 min-h-[400px] overflow-hidden">
                  <AnalysisPanel
                    analysisData={analysisData}
                    isAnalyzing={isAnalyzing}
                    error={analyzeError}
                  />
                </div>

                {/* Prompt Panel */}
                <div className="p-4 bg-muted/20 rounded-2xl border border-border/30 min-h-[400px]">
                  <PromptPanel
                    analysisData={analysisData}
                    onGenerate={onGenerate}
                    isGenerating={isGenerating}
                    error={generateError}
                  />
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </div>
    </section>
  )
}
