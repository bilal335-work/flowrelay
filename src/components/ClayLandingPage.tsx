"use client";

import { useEffect } from "react";
import Lenis from "lenis";
import "lenis/dist/lenis.css";
import "@/sections/clay-sections.css";
import "@/sections/hero-and-navigation/style.css";
import "@/sections/customer-proof/style.css";
import "@/sections/gtm-engineering-use-cases/style.css";
import "@/sections/build-prompt/style.css";
import "@/sections/data-marketplace/style.css";
import "@/sections/business-agents/style.css";
import "@/sections/visual-orchestration/style.css";
import "@/sections/play-activation/style.css";
import "@/sections/rep-productivity/style.css";
import "@/sections/customer-stories/style.css";
import "@/sections/gtm-learning-and-resources/style.css";
import "@/sections/footer/style.css";

import HeroAndNavigation from "@/sections/hero-and-navigation/App.jsx";
import CustomerProof from "@/sections/customer-proof/App.jsx";
import GtmEngineeringUseCases from "@/sections/gtm-engineering-use-cases/App.jsx";
import BuildPrompt from "@/sections/build-prompt/App.jsx";
import DataMarketplace from "@/sections/data-marketplace/App.jsx";
import BusinessAgents from "@/sections/business-agents/App.jsx";
import VisualOrchestration from "@/sections/visual-orchestration/App.jsx";
import PlayActivation from "@/sections/play-activation/App.jsx";
import RepProductivity from "@/sections/rep-productivity/App.jsx";
import CustomerStories from "@/sections/customer-stories/App.jsx";
import GtmLearningAndResources from "@/sections/gtm-learning-and-resources/App.jsx";
import Footer from "@/sections/footer/App.jsx";

export function ClayLandingPage() {
  useEffect(() => {
    const lenis = new Lenis({
      lerp: 0.16,
      smoothWheel: true,
      wheelMultiplier: 1.45,
      touchMultiplier: 1.8,
      syncTouch: false,
      autoRaf: true,
      respectReducedMotion: false,
    });

    const handleAnchorClick = (e: MouseEvent) => {
      const target = (e.target as HTMLElement | null)?.closest("a[href^='#']") as
        | HTMLAnchorElement
        | null;
      if (!target) return;
      const hash = target.getAttribute("href");
      if (!hash || hash === "#") return;
      const dest = document.querySelector(hash);
      if (dest instanceof HTMLElement) {
        e.preventDefault();
        lenis.scrollTo(dest, {
          offset: -12,
          duration: 0.75,
          easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
        });
      }
    };

    document.addEventListener("click", handleAnchorClick);

    return () => {
      document.removeEventListener("click", handleAnchorClick);
      lenis.destroy();
    };
  }, []);

  return (
    <div className="clay-landing-root">
      <div className="hero-and-navigation-root"><HeroAndNavigation /></div>
      <div className="customer-proof-root"><CustomerProof /></div>
      <div className="gtm-engineering-use-cases-root"><GtmEngineeringUseCases /></div>
      <div className="build-prompt-root"><BuildPrompt /></div>
      <div className="data-marketplace-root"><DataMarketplace /></div>
      <div className="business-agents-root"><BusinessAgents /></div>
      <div className="visual-orchestration-root"><VisualOrchestration /></div>
      <div className="play-activation-root"><PlayActivation /></div>
      <div className="rep-productivity-root"><RepProductivity /></div>
      <div className="customer-stories-root"><CustomerStories /></div>
      <div className="gtm-learning-and-resources-root"><GtmLearningAndResources /></div>
      <div className="footer-root"><Footer /></div>
    </div>
  );
}
