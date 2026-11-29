"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { createPortal } from "react-dom";
import { useEffect, useLayoutEffect, useMemo } from "react";

import { GuideMobileSheet } from "@/features/guide/components/guide-mobile-sheet";
import { GuideTourNudge } from "@/features/guide/components/guide-tour-nudge";
import { getWealthMobileGuideSteps } from "@/features/guide/config/wealth-overview-guide";
import { getTaxPlannerMobileGuideSteps } from "@/features/guide/config/tax-planner-guide";
import { getWealthGuideControls, getWealthGuideNudgeCopy } from "@/features/guide/dialogs/wealth-dialogs";
import { getTaxPlannerGuideControls, getTaxPlannerGuideNudgeCopy } from "@/features/guide/dialogs/tax-planner-dialogs";
import type { ProductGuideStepState } from "@/features/guide/components/workspace-desktop-guide";
import { useMobileGuideController, type ProductGuideJourney } from "@/features/guide/hooks/use-dashboard-sidebar-guide-controller";
import { getVisibleTarget, useGuideTargetLayout } from "@/features/guide/hooks/use-guide-target-layout";
import type { AppLocale } from "@/lib/locale/app-locale";
import { DEFAULT_LOCALE } from "@/lib/locale/app-locale";

const guideMotionEase = [0.22, 1, 0.36, 1] as const;

type WorkspaceMobileGuideProps = {
  locale?: AppLocale;
  journey: ProductGuideJourney;
  onGuideStepChange?: (state: ProductGuideStepState) => void;
};

export function WorkspaceMobileGuide({
  locale = DEFAULT_LOCALE,
  journey,
  onGuideStepChange,
}: WorkspaceMobileGuideProps) {
  const isWealthJourney = journey === "wealth";
  const isTaxPlannerJourney = journey === "tax-planner";
  const reduceMotion = useReducedMotion();

  const {
    acceptGuideNudge,
    acknowledgeGuideAutoStart,
    dismissGuideNudge,
    finishGuide,
    guideRun,
    isGuideActive,
    nudgeOpen,
    setSkipConfirmationOpen,
    setStepIndex,
    setSuppressContextualPrompts,
    skipConfirmationOpen,
    skipGuide,
    snoozeGuideNudge,
    stepIndex,
    suppressContextualPrompts,
  } = useMobileGuideController(journey);

  const guideControls = useMemo(() => isTaxPlannerJourney ? getTaxPlannerGuideControls(locale) : getWealthGuideControls(locale), [isTaxPlannerJourney, locale]);
  const guideNudgeCopy = useMemo(() => isTaxPlannerJourney ? getTaxPlannerGuideNudgeCopy(locale) : getWealthGuideNudgeCopy(locale), [isTaxPlannerJourney, locale]);
  const steps = useMemo(() => isTaxPlannerJourney ? getTaxPlannerMobileGuideSteps(locale) : getWealthMobileGuideSteps(locale), [isTaxPlannerJourney, locale]);

  const currentStep = steps[stepIndex];
  const isLastStep = stepIndex === steps.length - 1;
  const isDimOnlyStep = !currentStep?.target;
  const preferSidebar = currentStep?.highlightStyle === "navigation";
  const targetSnapshot = useGuideTargetLayout(currentStep?.target ?? null, isGuideActive && !isDimOnlyStep, {
    preferSidebar,
  });
  const spotlightRect = targetSnapshot?.spotlightRect ?? null;

  // Reserve space only during this tour so the final help target can sit above
  // the sheet. Normal planner composition is unchanged after dismissal.
  useLayoutEffect(() => {
    if (!isTaxPlannerJourney || !isGuideActive) return;
    const workspace = document.querySelector<HTMLElement>(".wealth-tax-planner-workspace");
    const sheet = document.querySelector<HTMLElement>(".guide-mobile-sheet");
    if (!workspace || !sheet) return;
    const previous = workspace.style.paddingBottom;
    const reserve = () => { workspace.style.paddingBottom = sheet.getBoundingClientRect().height + 96 + "px"; };
    reserve();
    const observer = new ResizeObserver(reserve);
    observer.observe(sheet);
    return () => {
      observer.disconnect();
      workspace.style.paddingBottom = previous;
      requestAnimationFrame(() => {
        // Finish opens permanent help: keep that dialog's focus. Skipping
        // instead returns keyboard users to the always-visible tour launcher.
        if (!document.querySelector('dialog[open], [role="dialog"]')) {
          document.querySelector<HTMLElement>(".mobile-app-header-guide-button")?.focus({ preventScroll: true });
        }
      });
    };
  }, [isTaxPlannerJourney, isGuideActive]);

  useLayoutEffect(() => {
    if (!isTaxPlannerJourney || !isGuideActive || !currentStep?.target) return;
    const frame = requestAnimationFrame(() => {
      const target = getVisibleTarget(currentStep.target!);
      if (target) window.scrollBy({ top: target.getBoundingClientRect().top - 88, behavior: "instant" });
    });
    return () => cancelAnimationFrame(frame);
  }, [isTaxPlannerJourney, isGuideActive, currentStep?.target]);

  useEffect(() => {
    if (!isWealthJourney) return;
    window.dispatchEvent(new CustomEvent("wealth-overview-guide:calculators", { detail: { open: isGuideActive && currentStep?.id === "calculators" } }));
    return () => {
      window.dispatchEvent(new CustomEvent("wealth-overview-guide:calculators", { detail: { open: false } }));
    };
  }, [currentStep?.id, isGuideActive, isWealthJourney]);

  useEffect(() => {
    onGuideStepChange?.({ active: isGuideActive, stepId: isGuideActive ? currentStep?.id ?? null : null });
  }, [currentStep?.id, isGuideActive, onGuideStepChange]);

  useEffect(() => {
    if (!isGuideActive) {
      return;
    }

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSkipConfirmationOpen(true);
      } else if (event.key === "ArrowRight" && !skipConfirmationOpen) {
        event.preventDefault();
        moveNext();
      } else if (event.key === "ArrowLeft" && !skipConfirmationOpen && stepIndex > 0) {
        event.preventDefault();
        movePrevious();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isGuideActive, setSkipConfirmationOpen, skipConfirmationOpen, stepIndex]);

  function movePrevious() {
    setStepIndex((index) => Math.max(0, index - 1));
  }

  function moveNext() {
    if (isLastStep) {
      finishGuide({
        status: suppressContextualPrompts ? "dismissed" : "completed",
        suppressContextualPrompts,
      });
      return;
    }

    setStepIndex((index) => index + 1);
  }

  const motionDuration = reduceMotion ? 0.01 : 0.42;
  const canRenderGuide = Boolean(isGuideActive && guideRun && currentStep);
  const showSpotlight = Boolean(!isDimOnlyStep && spotlightRect);

  useLayoutEffect(() => {
    if (canRenderGuide && guideRun?.trigger === "auto") {
      acknowledgeGuideAutoStart();
    }
  }, [acknowledgeGuideAutoStart, canRenderGuide, guideRun]);

  const nudgeLayer =
    nudgeOpen && typeof document !== "undefined"
      ? createPortal(
          <GuideTourNudge
            {...guideNudgeCopy}
            locale={locale}
            onAccept={acceptGuideNudge}
            onDismiss={dismissGuideNudge}
            onSnooze={snoozeGuideNudge}
          />,
          document.body,
        )
      : null;

  if (!canRenderGuide || !guideRun || !currentStep || typeof document === "undefined") {
    return nudgeLayer;
  }

  return (
    <>
      {nudgeLayer}
      {createPortal(
        <AnimatePresence mode="wait">
          <motion.div
            animate={{ opacity: 1 }}
            className="guide-mobile-root"
            exit={{ opacity: 0 }}
            initial={{ opacity: 0 }}
            key={`guide-mobile-layer-${guideRun.id}`}
            transition={{ duration: reduceMotion ? 0.01 : 0.22, ease: guideMotionEase }}
          >
            <div aria-hidden="true" className="guide-mobile-interaction-layer" />
            <div aria-hidden="true" className="guide-mobile-dim" />
            {showSpotlight && spotlightRect ? (
              <motion.div
                animate={{
                  height: spotlightRect.height + 10,
                  left: spotlightRect.left - 5,
                  opacity: 1,
                  scale: 1,
                  top: spotlightRect.top - 5,
                  width: spotlightRect.width + 10,
                }}
                aria-hidden="true"
                className={`guide-mobile-spotlight guide-mobile-spotlight-${currentStep.highlightStyle ?? "region"}`}
                initial={false}
                transition={{ duration: motionDuration, ease: guideMotionEase }}
              />
            ) : null}

            <GuideMobileSheet
              characterPose={currentStep.characterPose}
              compact={stepIndex > 0}
              controls={guideControls}
              dialog={currentStep.dialog}
              isDrawerTransitioning={false}
              isLastStep={isLastStep}
              isSkipConfirmationOpen={skipConfirmationOpen}
              isWelcomeStep={stepIndex === 0}
              locale={locale}
              onCancelSkip={() => setSkipConfirmationOpen(false)}
              onClose={isTaxPlannerJourney ? skipGuide : () => setSkipConfirmationOpen(true)}
              onConfirmSkip={skipGuide}
              onNext={moveNext}
              onPrevious={movePrevious}
              onSkip={isTaxPlannerJourney ? skipGuide : () => setSkipConfirmationOpen(true)}
              onSuppressContextualPromptsChange={setSuppressContextualPrompts}
              stepCount={steps.length}
              stepIndex={stepIndex}
              suppressContextualPrompts={suppressContextualPrompts}
            />
          </motion.div>
        </AnimatePresence>,
        document.body,
      )}
    </>
  );
}
