/**
 * Centralized Visual Direction Configuration — "Sea of Stars Sombrio" (Berserk: Vale de Godo).
 *
 * Every visual layer (color grading, vignette, film grain, cold/warm lighting, cast shadows,
 * sprite rim/tint, terrain blending, water reflections, foreground fade, fog, optional ambient
 * particles, and HUD styling) is controlled from this single file so you can toggle or tune
 * intensities cleanly without hunting magic numbers.
 *
 * Also exposed on `window.__VISUAL_CONFIG__` in the browser for live runtime tweaking.
 */

export interface VisualConfig {
  palette: {
    coldShadow: string;
    coldDeep: string;
    deadGrassDark: string;
    deadGrassLight: string;
    dirtLight: string;
    dirtDark: string;
    stoneLight: string;
    stoneDark: string;
    oldWoodLight: string;
    oldWoodDark: string;
    warmLight: string;
    warmCore: string;
    bloodAccent: string;
    bloodGlow: string;
    mist: string;
  };

  /** Etapa 1: Final color grading (cheap Canvas 2D compositing — zero per-pixel CPU loops) */
  colorGrading: {
    enabled: boolean;
    /** Desaturation strength via Canvas 'saturation' blend (0..1) */
    desaturateAlpha: number;
    /** Cool steel-blue dusk multiply strength inside the Safe Zone (0..1) */
    coldMultiplyAlpha: number;
    /** Extra cold darkening smoothly blended when walking east past the bridge toward Midland */
    outOfSafeZoneExtraCold: number;
    /** RGB for the cool dusk multiply tint (#2b3440) */
    coldTintRgb: [number, number, number];
    /** Subtle vertical S-curve contrast wash via 'soft-light' (0..0.35) */
    contrastOverlayAlpha: number;
  };

  /** Etapa 1: Soft dark blue-black edge vignette */
  vignette: {
    enabled: boolean;
    /** Inner clear combat circle radius as a ratio of min(viewportW, viewportH) */
    innerRadiusRatio: number;
    /** Edge darkness alpha inside the Safe Zone (0..1) */
    edgeAlpha: number;
    /** Extra edge darkness alpha outside the Safe Zone */
    outOfSafeZoneBoost: number;
    /** Cool midnight-slate RGB (#12161e) */
    rgb: [number, number, number];
  };

  /** Etapa 1: Subtle analog film grain (pre-rendered offscreen tile, zero per-frame allocation) */
  filmGrain: {
    enabled: boolean;
    /** Base grain opacity (recommended 0.03–0.05) */
    alpha: number;
    /** Extra grain opacity added as sanity drops toward 0 */
    lowSanityExtraAlpha: number;
    /** Size of the pre-rendered seamless monochrome noise tile in px */
    tileSize: number;
    /** Grain jitter refresh cadence in Hz (subtle analog flicker) */
    stepHz: number;
  };

  /** Etapa 1 & 9: Dynamic visual response for Berserker Rage & low Sanity */
  rageAtmosphere: {
    enabled: boolean;
    vignetteAlpha: number;
    warmShiftAlpha: number;
    pulseSpeed: number;
  };

  lowSanityAtmosphere: {
    enabled: boolean;
    /** Sanity ratio (0..1) below which subtle dread heartbeat & grain start intensifying */
    threshold: number;
    /** Max heartbeat crimson-dark edge pulse alpha at 0% sanity */
    maxPulseAlpha: number;
    heartbeatHz: number;
  };

  /** Etapa 2: Cold darkness lightmap layer punched out by warm hearth/lantern/window lights */
  lighting: {
    enabled: boolean;
    /** Cold overcast ambient RGB (#263140) multiplied across unlit areas */
    ambientColdRgb: [number, number, number];
    /** Ambient cold darkness strength inside the Safe Zone (0..1) */
    ambientDarknessAlpha: number;
    /** Additional cold darkening outside the Safe Zone (past the stone bridge) */
    outOfSafeZoneExtraDarkness: number;
    /** Offscreen lightmap resolution scale (0.5 = half-res = 4x cheaper + naturally soft falloff) */
    lightmapResolutionScale: number;
    /** Strength with which lights carve warm pools out of the cold lightmap */
    lightPunchStrength: number;
    /** Multiplier for the subtle additive bloom halos rendered after the lightmap */
    warmGlowBoost: number;
    flickerEnabled: boolean;
  };

  /** Etapa 3: Contact AO ellipses + long directional cast shadows */
  shadows: {
    contactEnabled: boolean;
    projectedEnabled: boolean;
    /** Dominant overcast NW light -> shadows project slightly SE */
    skewX: number;
    scaleY: number;
    alpha: number;
    color: string;
  };

  /** Etapa 4: Environmental sprite tint, warm rim light near fires, & hit-stop/impact polish */
  spriteIntegration: {
    envTintEnabled: boolean;
    rimLightEnabled: boolean;
    hitStopMs: number;
  };

  /** Etapa 5: Terrain low-frequency stains & softer grass/path transitions */
  terrain: {
    macroStainsEnabled: boolean;
    stainAlpha: number;
  };

  /** Etapa 6: River reflections, shore foam & specular water glints */
  water: {
    reflectionsEnabled: boolean;
    reflectionAlpha: number;
    waveAmp: number;
    foamEnabled: boolean;
    specularEnabled: boolean;
  };

  /** Etapa 7: Foreground occluder fade & distant parallax framing */
  depthLayers: {
    foregroundFadeEnabled: boolean;
    foregroundMinAlpha: number;
    parallaxEnabled: boolean;
  };

  /** Etapa 8: Layered drifting mist & strictly optional pooled low-cap ambient particles */
  fog: {
    enabled: boolean;
    alpha: number;
    riverDensityBoost: number;
  };

  ambientParticles: {
    /** Disabled until Etapa 8 (and always toggleable + auto-throttled by fpsFloor) */
    enabled: boolean;
    maxCount: number;
    fpsFloor: number;
  };

  /** Etapa 9: Clean dark-fantasy HUD */
  hud: {
    minimalStyleEnabled: boolean;
    contextualPromptsOnly: boolean;
  };
}

export const VISUAL_CONFIG: VisualConfig = {
  palette: {
    coldShadow: '#2b3440',
    coldDeep: '#1c222b',
    deadGrassDark: '#4a5548',
    deadGrassLight: '#5c6650',
    dirtLight: '#6b5a49',
    dirtDark: '#57493c',
    stoneLight: '#6e7276',
    stoneDark: '#4c5157',
    oldWoodLight: '#5a4632',
    oldWoodDark: '#3e2f22',
    warmLight: '#ffb35c',
    warmCore: '#ffe3b3',
    bloodAccent: '#8e1f1f',
    bloodGlow: '#c62f2f',
    mist: '#aebac2',
  },

  colorGrading: {
    enabled: true,
    desaturateAlpha: 0.14,
    // Kept subtle now that Etapa 2's cold lightmap carries the primary dusk darkness (punched open by warm lights)
    coldMultiplyAlpha: 0.12,
    outOfSafeZoneExtraCold: 0.08,
    coldTintRgb: [43, 52, 64], // #2b3440
    contrastOverlayAlpha: 0.12,
  },

  vignette: {
    enabled: true,
    innerRadiusRatio: 0.44,
    edgeAlpha: 0.44,
    outOfSafeZoneBoost: 0.16,
    rgb: [18, 22, 30], // #12161e
  },

  filmGrain: {
    enabled: true,
    alpha: 0.04,
    lowSanityExtraAlpha: 0.055,
    tileSize: 160,
    stepHz: 12,
  },

  rageAtmosphere: {
    enabled: true,
    vignetteAlpha: 0.38,
    warmShiftAlpha: 0.12,
    pulseSpeed: 9.5,
  },

  lowSanityAtmosphere: {
    enabled: true,
    threshold: 0.45,
    maxPulseAlpha: 0.24,
    heartbeatHz: 1.6,
  },

  lighting: {
    enabled: true,
    ambientColdRgb: [38, 49, 64], // #263140 moody Berserk blue-slate dusk
    ambientDarknessAlpha: 0.48,
    outOfSafeZoneExtraDarkness: 0.16,
    lightmapResolutionScale: 0.5,
    lightPunchStrength: 1.0,
    warmGlowBoost: 1.0,
    flickerEnabled: true,
  },

  shadows: {
    contactEnabled: true,
    projectedEnabled: false, // Activated in Etapa 3
    skewX: 0.58, // Light from NW -> shadow projects SE
    scaleY: 0.38,
    alpha: 0.32,
    color: '#141a24',
  },

  spriteIntegration: {
    envTintEnabled: false, // Activated in Etapa 4
    rimLightEnabled: false,
    hitStopMs: 36,
  },

  terrain: {
    macroStainsEnabled: false, // Activated in Etapa 5
    stainAlpha: 0.22,
  },

  water: {
    reflectionsEnabled: false, // Activated in Etapa 6
    reflectionAlpha: 0.34,
    waveAmp: 3.0,
    foamEnabled: false,
    specularEnabled: false,
  },

  depthLayers: {
    foregroundFadeEnabled: false, // Activated in Etapa 7
    foregroundMinAlpha: 0.38,
    parallaxEnabled: false,
  },

  fog: {
    enabled: false, // Activated in Etapa 8
    alpha: 0.16,
    riverDensityBoost: 1.4,
  },

  ambientParticles: {
    enabled: false, // Optional & toggled in Etapa 8
    maxCount: 80,
    fpsFloor: 48,
  },

  hud: {
    minimalStyleEnabled: false, // Activated in Etapa 9
    contextualPromptsOnly: true,
  },
};

// Expose for live tuning in browser DevTools console (e.g. __VISUAL_CONFIG__.filmGrain.enabled = false)
if (typeof window !== 'undefined') {
  (window as unknown as Record<string, unknown>).__VISUAL_CONFIG__ = VISUAL_CONFIG;
}
