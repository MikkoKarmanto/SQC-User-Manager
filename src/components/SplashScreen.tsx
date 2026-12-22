import { useEffect, useState, useRef } from "react";
import AppLogo from "./AppLogo";

interface SplashScreenProps {
  onComplete: () => void;
}

export default function SplashScreen({ onComplete }: SplashScreenProps) {
  const [loadingStep, setLoadingStep] = useState("Initializing...");
  const [progress, setProgress] = useState(0);
  const [fadeOut, setFadeOut] = useState(false);
  const completedRef = useRef(false);

  useEffect(() => {
    const steps = [
      { message: "Initializing application...", duration: 500 },
      { message: "Loading configuration...", duration: 600 },
      { message: "Connecting to services...", duration: 700 },
      { message: "Preparing workspace...", duration: 500 },
      { message: "Ready!", duration: 300 },
    ];

    let currentStep = 0;
    let currentProgress = 0;

    const runSteps = () => {
      if (currentStep < steps.length) {
        const step = steps[currentStep];
        setLoadingStep(step.message);

        const progressIncrement = 100 / steps.length;
        currentProgress += progressIncrement;
        setProgress(currentProgress);

        setTimeout(() => {
          currentStep++;
          runSteps();
        }, step.duration);
      } else {
        setTimeout(() => {
          setFadeOut(true);
          setTimeout(() => {
            if (!completedRef.current) {
              completedRef.current = true;
              onComplete();
            }
          }, 400);
        }, 250);
      }
    };

    runSteps();
  }, [onComplete]);

  return (
    <div
      className={`relative flex h-screen w-screen flex-col items-center justify-center overflow-hidden border border-border bg-background text-foreground select-none transition-opacity duration-300 ${
        fadeOut ? "opacity-0" : "opacity-100"
      }`}
    >
      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 h-64 w-64 rounded-full bg-primary/15 blur-3xl"
      />

      <div className="relative z-10 flex w-full max-w-sm flex-col items-center px-8 text-center">
        <div className="mb-5 rounded-3xl p-1 shadow-lg shadow-primary/20">
          <AppLogo className="h-20 w-20" />
        </div>

        <h1 className="text-2xl font-bold tracking-tight text-foreground">SAFEQ Cloud User Manager</h1>
        <p className="mt-1.5 text-sm text-muted-foreground">Desktop Tool for User Management</p>

        <div className="mt-8 w-full space-y-2.5">
          <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-primary transition-all duration-300 ease-out"
              style={{ width: `${progress}%` }}
            />
          </div>
          <p className="min-h-[1.25rem] text-xs font-medium text-muted-foreground">{loadingStep}</p>
        </div>

        <footer className="mt-8 text-xs text-muted-foreground/80">
          Version {import.meta.env.PACKAGE_VERSION || "1.0.0"}
        </footer>
      </div>
    </div>
  );
}
