import React, { useState, useEffect } from 'react';

export const TerminalLoader: React.FC = () => {
  const [dots, setDots] = useState('');
  const [loadingSteps, setLoadingSteps] = useState<string[]>([]);
  
  const steps = [
    'Initializing WebAssembly runtime',
    'Loading taskwarrior.wasm',
    'Mounting virtual filesystem',
    'Preparing terminal environment',
  ];

  useEffect(() => {
    // Animate dots
    const dotsInterval = setInterval(() => {
      setDots(prev => {
        if (prev.length >= 3) return '';
        return prev + '.';
      });
    }, 400);

    // Add loading steps one by one
    let stepIndex = 0;
    const stepInterval = setInterval(() => {
      if (stepIndex < steps.length) {
        setLoadingSteps(prev => [...prev, steps[stepIndex]]);
        stepIndex++;
      }
    }, 600);

    return () => {
      clearInterval(dotsInterval);
      clearInterval(stepInterval);
    };
  }, []);

  return (
    <div className="fixed inset-0 bg-background flex items-center justify-center z-[2000] font-mono">
      <div className="border-2 border-border bg-card p-6 md:p-8 max-w-2xl w-full mx-4">
        {/* Terminal Header */}
        <div className="border-b-2 border-border pb-3 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-3 h-3 border-2 border-destructive bg-destructive/20"></div>
            <div className="w-3 h-3 border-2 border-yellow-500 bg-yellow-500/20"></div>
            <div className="w-3 h-3 border-2 border-green-500 bg-green-500/20"></div>
            <span className="ml-3 text-sm text-muted-foreground uppercase tracking-wide">
              Taskwarrior Loader
            </span>
          </div>
        </div>

        {/* Terminal Content */}
        <div className="space-y-2 text-sm">
          {loadingSteps.map((step, index) => (
            <div key={index} className="flex items-start gap-2">
              <span className="text-accent">[{index + 1}/{steps.length}]</span>
              <span className="text-foreground">{step}</span>
              {index === loadingSteps.length - 1 && (
                <span className="text-accent animate-pulse">{dots}</span>
              )}
            </div>
          ))}
          
          {loadingSteps.length === steps.length && (
            <div className="flex items-center gap-2 mt-4 pt-4 border-t-2 border-border">
              <span className="text-secondary">$</span>
              <span className="text-muted-foreground">Starting taskwarrior</span>
              <span className="inline-block w-2 h-4 bg-accent animate-pulse ml-1"></span>
            </div>
          )}
        </div>

        {/* Progress Bar */}
        <div className="mt-6 border-2 border-border h-6 overflow-hidden relative">
          <div 
            className="h-full bg-accent/20 border-r-2 border-accent transition-all duration-500"
            style={{ 
              width: `${(loadingSteps.length / steps.length) * 100}%` 
            }}
          >
            <div className="h-full bg-accent/10 animate-pulse"></div>
          </div>
          <div className="absolute inset-0 flex items-center justify-center text-xs font-bold text-accent uppercase tracking-wide">
            {Math.round((loadingSteps.length / steps.length) * 100)}%
          </div>
        </div>
      </div>
    </div>
  );
};
