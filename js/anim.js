(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.Anim = factory();
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof window !== 'undefined' ? window : this), function () {
  'use strict';

  const DEG = Math.PI / 180;
  const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
  const lerp = (a, b, t) => a + (b - a) * t;

  // ---------------------------------------------------------------------------
  // Easing functions
  // ---------------------------------------------------------------------------
  const EASINGS = {
    linear: t => t,
    easeIn: t => t * t,
    easeOut: t => 1 - (1 - t) * (1 - t),
    easeInOut: t => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
    easeInCubic: t => t * t * t,
    easeOutCubic: t => 1 - Math.pow(1 - t, 3),
    swingAccel: t => (t < 0.15 ? 0.06 * (t / 0.15) : 0.06 + 0.94 * Math.pow((t - 0.15) / 0.85, 2.4))
  };

  function applyEase(name, t) {
    const fn = EASINGS[name] || EASINGS.easeInOut;
    return fn(clamp(t, 0, 1));
  }

  // ---------------------------------------------------------------------------
  // Body proportions (6-head friendly athletic silhouette, height ~96px at scale=1)
  // Coordinate system: (0, 0) = ground beneath feet, +x = facing right, -y = up
  // ---------------------------------------------------------------------------
  const BASE_DIMS = {
    torsoLen: 26,
    neckToHead: 11.5,
    headRx: 7.4,
    headRy: 8.3,
    shoulderDrop: 3.5,
    shoulderHalfW: 8.4,
    hipHalfW: 5.4,
    upperArm: 14.5,
    forearm: 13.5,
    thigh: 21,
    shin: 20,
    batLen: 37
  };

  const BUILDS = {
    slim:   { w: 0.84, limb: 0.85, h: 1.03, head: 0.97 },
    normal: { w: 1.00, limb: 1.00, h: 1.00, head: 1.00 },
    big:    { w: 1.26, limb: 1.20, h: 0.99, head: 1.03 }
  };

  function getBuild(build) {
    return BUILDS[build] || BUILDS.normal;
  }

  // ---------------------------------------------------------------------------
  // Default keyframe parameters
  // Angles in degrees:
  // - torso, head: 0 = straight UP, + = lean forward (+x), - = lean back (-x)
  // - lThigh, rThigh, lArm, rArm, lFore, rFore, batAngle:
  //     0 = straight DOWN (+y), +90 = forward (+x), -90 = back (-x), ±180 = UP (-y)
  // - lKnee, rKnee: knee bend BACKWARD (>= 0), shinWorld = thigh - knee
  // ---------------------------------------------------------------------------
  const DEFAULT_STATE = {
    px: 0,
    py: -45,
    torso: 4,
    head: 2,
    twist: 0.45,        // -1..1 chest orientation (controls L/R shoulder spread)
    hipTwist: 0.45,
    lThigh: 12,
    lKnee: 14,
    rThigh: -12,
    rKnee: 12,
    lArm: 16,
    lFore: 50,
    rArm: -10,
    rFore: 25,
    batAngle: -148,
    batScale: 1,
    batPlane: 0,        // 1 = use 3D horizontal swing plane (batYaw, batPitch)
    batYaw: -74,        // deg: -90 behind batter, 0 across plate toward camera, +90 forward contact
    batPitch: 56,       // deg: +90 straight up, 0 horizontal level
    batDetachX: 0,
    batDetachY: 0,
    batDetachSpin: 0,
    batDetached: 0,
    twoHandBat: 0,
    ballVisible: 0,
    swingArc: 0,
    lArmFront: 0,
    rArmFront: 1,
    lLegFront: 1,
    rLegFront: 0
  };

  const NUMERIC_KEYS = Object.keys(DEFAULT_STATE);

  function kf(at, name, vals, ease) {
    return { at, name, ease: ease || 'easeInOut', vals };
  }

  // ---------------------------------------------------------------------------
  // Animation Clips (20 motions)
  // ---------------------------------------------------------------------------
  const CLIPS = {
    // 1. Overhand Pitch (5 keys, 900ms, release at 630ms = 0.70)
    pitch_over: {
      durationMs: 900,
      loop: false,
      releaseAt: 0.70,
      tool: 'pitch',
      keys: [
        kf(0.00, 'set', {
          px: 0, py: -45, torso: 4, head: 4, twist: 0.25, hipTwist: 0.3,
          lThigh: 14, lKnee: 16, rThigh: -10, rKnee: 14,
          lArm: 28, lFore: 110, rArm: 22, rFore: 105,
          ballVisible: 1, lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }),
        kf(0.28, 'legLift', {
          px: -4, py: -45, torso: -8, head: 4, twist: -0.3, hipTwist: -0.25,
          lThigh: 122, lKnee: 118, rThigh: 4, rKnee: 12,
          lArm: 34, lFore: 122, rArm: 26, rFore: 118,
          ballVisible: 1, lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(0.54, 'stride', {
          px: 12, py: -35, torso: 18, head: 6, twist: -0.15, hipTwist: 0.35,
          lThigh: 62, lKnee: 38, rThigh: -46, rKnee: 16,
          lArm: 94, lFore: 112, rArm: -124, rFore: -172,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.70, 'release', {
          px: 18, py: -37, torso: 26, head: 8, twist: 0.65, hipTwist: 0.7,
          lThigh: 46, lKnee: 30, rThigh: -52, rKnee: 46,
          lArm: 18, lFore: 104, rArm: -210, rFore: -200,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(1.00, 'follow', {
          px: 20, py: -38, torso: 38, head: 10, twist: 0.85, hipTwist: 0.6,
          lThigh: 32, lKnee: 30, rThigh: -60, rKnee: 52,
          lArm: -42, lFore: -8, rArm: -338, rFore: -344,
          ballVisible: 0, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 2. Three-Quarter Pitch (5 keys, 900ms, release at 612ms = 0.68)
    pitch_three: {
      durationMs: 900,
      loop: false,
      releaseAt: 0.68,
      tool: 'pitch',
      keys: [
        kf(0.00, 'set', {
          px: 0, py: -45, torso: 6, head: 4, twist: 0.3, hipTwist: 0.35,
          lThigh: 14, lKnee: 16, rThigh: -12, rKnee: 14,
          lArm: 26, lFore: 108, rArm: 20, rFore: 102,
          ballVisible: 1, lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }),
        kf(0.26, 'legLift', {
          px: -3, py: -45, torso: -6, head: 4, twist: -0.25, hipTwist: -0.2,
          lThigh: 114, lKnee: 112, rThigh: 4, rKnee: 14,
          lArm: 32, lFore: 118, rArm: 24, rFore: 114,
          ballVisible: 1, lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(0.52, 'stride', {
          px: 13, py: -34, torso: 22, head: 8, twist: 0.0, hipTwist: 0.4,
          lThigh: 64, lKnee: 38, rThigh: -48, rKnee: 16,
          lArm: 88, lFore: 110, rArm: -104, rFore: -154,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.68, 'release', {
          px: 19, py: -36, torso: 30, head: 8, twist: 0.72, hipTwist: 0.75,
          lThigh: 48, lKnee: 32, rThigh: -54, rKnee: 42,
          lArm: 10, lFore: 94, rArm: -236, rFore: -228,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(1.00, 'follow', {
          px: 21, py: -37, torso: 40, head: 10, twist: 0.9, hipTwist: 0.65,
          lThigh: 34, lKnee: 32, rThigh: -56, rKnee: 48,
          lArm: -44, lFore: -12, rArm: -344, rFore: -350,
          ballVisible: 0, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 3. Sidearm Pitch (5 keys, 900ms, release at 648ms = 0.72)
    pitch_side: {
      durationMs: 900,
      loop: false,
      releaseAt: 0.72,
      tool: 'pitch',
      keys: [
        kf(0.00, 'set', {
          px: 0, py: -44, torso: 10, head: 6, twist: 0.35, hipTwist: 0.35,
          lThigh: 16, lKnee: 22, rThigh: -14, rKnee: 18,
          lArm: 22, lFore: 102, rArm: 18, rFore: 98,
          ballVisible: 1, lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }),
        kf(0.28, 'legLift', {
          px: -2, py: -43, torso: 3, head: 6, twist: -0.18, hipTwist: -0.15,
          lThigh: 100, lKnee: 102, rThigh: 8, rKnee: 20,
          lArm: 28, lFore: 108, rArm: 20, rFore: 104,
          ballVisible: 1, lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(0.55, 'stride', {
          px: 13, py: -31, torso: 34, head: 12, twist: 0.1, hipTwist: 0.45,
          lThigh: 68, lKnee: 40, rThigh: -50, rKnee: 20,
          lArm: 80, lFore: 106, rArm: -74, rFore: -112,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.72, 'release', {
          px: 19, py: -33, torso: 42, head: 14, twist: 0.85, hipTwist: 0.8,
          lThigh: 52, lKnee: 38, rThigh: -52, rKnee: 40,
          lArm: 4, lFore: 90, rArm: -274, rFore: -268,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(1.00, 'follow', {
          px: 21, py: -35, torso: 44, head: 12, twist: 0.95, hipTwist: 0.7,
          lThigh: 38, lKnee: 36, rThigh: -52, rKnee: 46,
          lArm: -46, lFore: -14, rArm: -352, rFore: -356,
          ballVisible: 0, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 4. Batter Idle (loop, subtle breathing + bat waggle)
    bat_idle: {
      durationMs: 1200,
      loop: true,
      tool: 'bat',
      keys: [
        kf(0.00, 'ready', {
          px: 0, py: -43, torso: 9, head: 4, twist: 0.55, hipTwist: 0.5,
          lThigh: 24, lKnee: 28, rThigh: -20, rKnee: 24,
          lArm: 2, lFore: 120, rArm: -44, rFore: 136,
          batAngle: -148, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.25, 'waggleUp', {
          px: 0, py: -44, torso: 8, head: 4, twist: 0.52, hipTwist: 0.48,
          lThigh: 23, lKnee: 26, rThigh: -19, rKnee: 22,
          lArm: 4, lFore: 126, rArm: -48, rFore: 144,
          batAngle: -162, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(0.50, 'waggleMid', {
          px: 0, py: -42.5, torso: 10, head: 4, twist: 0.55, hipTwist: 0.5,
          lThigh: 25, lKnee: 30, rThigh: -21, rKnee: 26,
          lArm: 0, lFore: 118, rArm: -42, rFore: 130,
          batAngle: -136, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(0.75, 'waggleBack', {
          px: -0.5, py: -43.5, torso: 8.5, head: 4, twist: 0.5, hipTwist: 0.46,
          lThigh: 24, lKnee: 27, rThigh: -20, rKnee: 23,
          lArm: 2, lFore: 124, rArm: -46, rFore: 140,
          batAngle: -156, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(1.00, 'ready', {
          px: 0, py: -43, torso: 9, head: 4, twist: 0.55, hipTwist: 0.5,
          lThigh: 24, lKnee: 28, rThigh: -20, rKnee: 24,
          lArm: 2, lFore: 120, rArm: -44, rFore: 136,
          batAngle: -148, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut')
      ]
    },

    // 5. Batter Leg Kick load
    bat_legkick: {
      durationMs: 600,
      loop: false,
      tool: 'bat',
      keys: [
        kf(0.00, 'ready', {
          px: 0, py: -43, torso: 9, head: 4, twist: 0.55, hipTwist: 0.5,
          lThigh: 24, lKnee: 28, rThigh: -20, rKnee: 24,
          lArm: 2, lFore: 120, rArm: -44, rFore: 136,
          batAngle: -148, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.50, 'kickPeak', {
          px: -4, py: -43, torso: 4, head: 4, twist: 0.2, hipTwist: 0.15,
          lThigh: 74, lKnee: 84, rThigh: -6, rKnee: 20,
          lArm: -8, lFore: 126, rArm: -54, rFore: 142,
          batAngle: -164, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(1.00, 'plant', {
          px: 5, py: -41, torso: 13, head: 5, twist: 0.4, hipTwist: 0.45,
          lThigh: 34, lKnee: 32, rThigh: -26, rKnee: 26,
          lArm: -6, lFore: 122, rArm: -52, rFore: 138,
          batAngle: -158, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn')
      ]
    },

    // 6. Batter Toe Tap load
    bat_toetap: {
      durationMs: 500,
      loop: false,
      tool: 'bat',
      keys: [
        kf(0.00, 'ready', {
          px: 0, py: -43, torso: 9, head: 4, twist: 0.55, hipTwist: 0.5,
          lThigh: 24, lKnee: 28, rThigh: -20, rKnee: 24,
          lArm: 2, lFore: 120, rArm: -44, rFore: 136,
          batAngle: -148, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.45, 'tap', {
          px: -2, py: -42, torso: 7, head: 4, twist: 0.3, hipTwist: 0.25,
          lThigh: 10, lKnee: 32, rThigh: -14, rKnee: 22,
          lArm: -4, lFore: 124, rArm: -50, rFore: 140,
          batAngle: -160, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(1.00, 'plant', {
          px: 4, py: -41, torso: 12, head: 5, twist: 0.45, hipTwist: 0.48,
          lThigh: 32, lKnee: 30, rThigh: -24, rKnee: 24,
          lArm: -2, lFore: 120, rArm: -48, rFore: 136,
          batAngle: -155, batScale: 1, twoHandBat: 1,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 7. Batter Swing (3D horizontal level swing plane, rapid acceleration into contact)
    swing: {
      durationMs: 480,
      loop: false,
      tool: 'bat',
      keys: [
        kf(0.00, 'load', {
          px: 2, py: -42, torso: 10, head: 5, twist: 0.35, hipTwist: 0.4,
          lThigh: 28, lKnee: 30, rThigh: -22, rKnee: 24,
          lArm: -4, lFore: 124, rArm: -50, rFore: 138,
          batPlane: 1, batYaw: -76, batPitch: 56, twoHandBat: 1, swingArc: 0,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.20, 'coil', {
          px: 4, py: -41, torso: 12, head: 5, twist: 0.2, hipTwist: 0.55,
          lThigh: 32, lKnee: 30, rThigh: -26, rKnee: 28,
          lArm: -10, lFore: 118, rArm: -54, rFore: 128,
          batPlane: 1, batYaw: -94, batPitch: 26, twoHandBat: 1, swingArc: 0.2,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.35, 'whip', {
          px: 6, py: -41, torso: 14, head: 6, twist: 0.65, hipTwist: 0.8,
          lThigh: 26, lKnee: 20, rThigh: -24, rKnee: 36,
          lArm: 42, lFore: 90, rArm: 24, rFore: 88,
          batPlane: 1, batYaw: -8, batPitch: 4, twoHandBat: 1, swingArc: 0.85,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(0.50, 'contact', {
          px: 7, py: -42, torso: 10, head: 6, twist: 0.85, hipTwist: 0.9,
          lThigh: 22, lKnee: 12, rThigh: -22, rKnee: 40,
          lArm: 74, lFore: 94, rArm: 56, rFore: 92,
          batPlane: 1, batYaw: 84, batPitch: 10, twoHandBat: 1, swingArc: 1.0,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(0.74, 'extension', {
          px: 6, py: -43, torso: 2, head: 4, twist: 0.75, hipTwist: 0.85,
          lThigh: 20, lKnee: 10, rThigh: -20, rKnee: 42,
          lArm: 116, lFore: 132, rArm: 94, rFore: 126,
          batPlane: 1, batYaw: 122, batPitch: 44, twoHandBat: 1, swingArc: 0.45,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(1.00, 'follow', {
          px: 4, py: -44, torso: -6, head: 2, twist: 0.5, hipTwist: 0.75,
          lThigh: 18, lKnee: 12, rThigh: -18, rKnee: 38,
          lArm: 146, lFore: 175, rArm: 126, rFore: 162,
          batPlane: 1, batYaw: 215, batPitch: 56, twoHandBat: 1, swingArc: 0,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOutCubic')
      ]
    },

    // 8. Swing & Miss (off-balance stumble / 휘청)
    swing_miss: {
      durationMs: 680,
      loop: false,
      tool: 'bat',
      keys: [
        kf(0.00, 'load', {
          px: 2, py: -42, torso: 10, head: 5, twist: 0.35, hipTwist: 0.4,
          lThigh: 28, lKnee: 30, rThigh: -22, rKnee: 24,
          lArm: -4, lFore: 124, rArm: -50, rFore: 138,
          batPlane: 1, batYaw: -76, batPitch: 54, twoHandBat: 1, swingArc: 0,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.32, 'whiff', {
          px: 8, py: -40, torso: 20, head: 8, twist: 0.85, hipTwist: 0.85,
          lThigh: 28, lKnee: 24, rThigh: -26, rKnee: 42,
          lArm: 78, lFore: 94, rArm: 60, rFore: 90,
          batPlane: 1, batYaw: 84, batPitch: 4, twoHandBat: 1, swingArc: 1.0,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(0.64, 'stumble', {
          px: 13, py: -34, torso: 36, head: 16, twist: 0.95, hipTwist: 0.9,
          lThigh: 42, lKnee: 52, rThigh: -46, rKnee: 64,
          lArm: 108, lFore: 136, rArm: 92, rFore: 126,
          batPlane: 1, batYaw: 205, batPitch: 24, twoHandBat: 1, swingArc: 0.2,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(1.00, 'recover', {
          px: 10, py: -39, torso: 18, head: 10, twist: 0.65, hipTwist: 0.65,
          lThigh: 32, lKnee: 36, rThigh: -20, rKnee: 30,
          lArm: 36, lFore: 74, rArm: 52, rFore: 76,
          batPlane: 1, batYaw: 112, batPitch: 16, twoHandBat: 0, swingArc: 0,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut')
      ]
    },

    // 9. Solid Contact + Bat Flip (배트 던지기/플립)
    swing_contact_flip: {
      durationMs: 900,
      loop: false,
      tool: 'bat',
      keys: [
        kf(0.00, 'load', {
          px: 2, py: -42, torso: 10, head: 5, twist: 0.35, hipTwist: 0.4,
          lThigh: 28, lKnee: 30, rThigh: -22, rKnee: 24,
          lArm: -4, lFore: 124, rArm: -50, rFore: 138,
          batPlane: 1, batYaw: -76, batPitch: 56, twoHandBat: 1, swingArc: 0,
          batDetached: 0, batDetachX: 0, batDetachY: 0, batDetachSpin: 0,
          lArmFront: 1, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.24, 'contact', {
          px: 7, py: -42, torso: 10, head: 4, twist: 0.85, hipTwist: 0.9,
          lThigh: 22, lKnee: 12, rThigh: -22, rKnee: 40,
          lArm: 74, lFore: 94, rArm: 56, rFore: 92,
          batPlane: 1, batYaw: 84, batPitch: 12, twoHandBat: 1, swingArc: 1.0,
          batDetached: 0, batDetachX: 0, batDetachY: 0, batDetachSpin: 0,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(0.46, 'admire', {
          px: 6, py: -44, torso: -8, head: -14, twist: 0.65, hipTwist: 0.7,
          lThigh: 18, lKnee: 12, rThigh: -16, rKnee: 24,
          lArm: 88, lFore: 118, rArm: 94, rFore: 112,
          batPlane: 0, batAngle: 116, batYaw: 90, batPitch: 32, twoHandBat: 0, swingArc: 0.2,
          batDetached: 0, batDetachX: 0, batDetachY: 0, batDetachSpin: 0,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(0.72, 'flipAir', {
          px: 9, py: -45, torso: -4, head: -12, twist: 0.6, hipTwist: 0.55,
          lThigh: 22, lKnee: 18, rThigh: -18, rKnee: 22,
          lArm: 22, lFore: 54, rArm: 114, rFore: 130,
          batPlane: 0, batAngle: 116, batYaw: 90, batPitch: 32, twoHandBat: 0, swingArc: 0,
          batDetached: 1, batDetachX: 22, batDetachY: -14, batDetachSpin: 190,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(1.00, 'strut', {
          px: 14, py: -45, torso: 4, head: -8, twist: 0.5, hipTwist: 0.45,
          lThigh: 30, lKnee: 26, rThigh: -22, rKnee: 24,
          lArm: -12, lFore: 24, rArm: 24, rFore: 46,
          batPlane: 0, batAngle: 116, batYaw: 90, batPitch: 32, twoHandBat: 0, swingArc: 0,
          batDetached: 1, batDetachX: 30, batDetachY: 16, batDetachSpin: 380,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut')
      ]
    },

    // 10. Home Run Trot (relaxed slow jog loop)
    hr_trot: {
      durationMs: 880,
      loop: true,
      tool: 'none',
      keys: [
        kf(0.00, 'stepA', {
          px: 0, py: -44, torso: 6, head: -4, twist: 0.45, hipTwist: 0.4,
          lThigh: 30, lKnee: 32, rThigh: -20, rKnee: 38,
          lArm: -18, lFore: 46, rArm: 26, rFore: 92,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.25, 'liftA', {
          px: 0, py: -47, torso: 5, head: -5, twist: 0.35, hipTwist: 0.3,
          lThigh: 6, lKnee: 20, rThigh: 4, rKnee: 46,
          lArm: 4, lFore: 68, rArm: 2, rFore: 68,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(0.50, 'stepB', {
          px: 0, py: -44, torso: 6, head: -4, twist: 0.25, hipTwist: 0.2,
          lThigh: -20, lKnee: 38, rThigh: 30, rKnee: 32,
          lArm: 26, lFore: 92, rArm: -18, rFore: 46,
          lArmFront: 0, rArmFront: 1, lLegFront: 0, rLegFront: 1
        }, 'easeInOut'),
        kf(0.75, 'liftB', {
          px: 0, py: -47, torso: 5, head: -5, twist: 0.35, hipTwist: 0.3,
          lThigh: 4, lKnee: 46, rThigh: 6, rKnee: 20,
          lArm: 2, lFore: 68, rArm: 4, rFore: 68,
          lArmFront: 0, rArmFront: 1, lLegFront: 0, rLegFront: 1
        }, 'easeInOut'),
        kf(1.00, 'stepA', {
          px: 0, py: -44, torso: 6, head: -4, twist: 0.45, hipTwist: 0.4,
          lThigh: 30, lKnee: 32, rThigh: -20, rKnee: 38,
          lArm: -18, lFore: 46, rArm: 26, rFore: 92,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut')
      ]
    },

    // 11. Sprint Run (4-frame athletic sprint loop, speed-scaled)
    run: {
      durationMs: 440,
      loop: true,
      tool: 'none',
      keys: [
        kf(0.00, 'strideR', {
          px: 0, py: -42, torso: 22, head: 8, twist: 0.35, hipTwist: 0.35,
          lThigh: 52, lKnee: 44, rThigh: -36, rKnee: 64,
          lArm: -42, lFore: 42, rArm: 52, rFore: 132,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.25, 'passR', {
          px: 0, py: -46, torso: 20, head: 7, twist: 0.25, hipTwist: 0.25,
          lThigh: 12, lKnee: 24, rThigh: 14, rKnee: 84,
          lArm: 12, lFore: 106, rArm: 8, rFore: 102,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut'),
        kf(0.50, 'strideL', {
          px: 0, py: -42, torso: 22, head: 8, twist: 0.15, hipTwist: 0.15,
          lThigh: -36, lKnee: 64, rThigh: 52, rKnee: 44,
          lArm: 52, lFore: 132, rArm: -42, rFore: 42,
          lArmFront: 0, rArmFront: 1, lLegFront: 0, rLegFront: 1
        }, 'easeInOut'),
        kf(0.75, 'passL', {
          px: 0, py: -46, torso: 20, head: 7, twist: 0.25, hipTwist: 0.25,
          lThigh: 14, lKnee: 84, rThigh: 12, rKnee: 24,
          lArm: 8, lFore: 102, rArm: 12, rFore: 106,
          lArmFront: 0, rArmFront: 1, lLegFront: 0, rLegFront: 1
        }, 'easeInOut'),
        kf(1.00, 'strideR', {
          px: 0, py: -42, torso: 22, head: 8, twist: 0.35, hipTwist: 0.35,
          lThigh: 52, lKnee: 44, rThigh: -36, rKnee: 64,
          lArm: -42, lFore: 42, rArm: 52, rFore: 132,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeInOut')
      ]
    },

    // 12. Diving Catch (full layout Superman dive)
    dive: {
      durationMs: 650,
      loop: false,
      tool: 'glove',
      keys: [
        kf(0.00, 'gather', {
          px: -10, py: -37, torso: 30, head: 10, twist: 0.35, hipTwist: 0.35,
          lThigh: 44, lKnee: 56, rThigh: -26, rKnee: 40,
          lArm: 58, lFore: 92, rArm: -34, rFore: 44,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }),
        kf(0.24, 'launch', {
          px: 0, py: -34, torso: 62, head: 22, twist: 0.25, hipTwist: 0.25,
          lThigh: -24, lKnee: 30, rThigh: -56, rKnee: 18,
          lArm: 108, lFore: 102, rArm: 22, rFore: 68,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.54, 'layout', {
          px: 14, py: -22, torso: 84, head: 34, twist: 0.2, hipTwist: 0.2,
          lThigh: -72, lKnee: 16, rThigh: -84, rKnee: 12,
          lArm: 102, lFore: 96, rArm: 68, rFore: 88,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(0.82, 'skid', {
          px: 22, py: -11, torso: 86, head: 28, twist: 0.2, hipTwist: 0.2,
          lThigh: -76, lKnee: 18, rThigh: -86, rKnee: 14,
          lArm: 112, lFore: 116, rArm: 42, rFore: 74,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(1.00, 'hold', {
          px: 24, py: -11, torso: 82, head: 20, twist: 0.3, hipTwist: 0.2,
          lThigh: -74, lKnee: 24, rThigh: -84, rKnee: 18,
          lArm: 124, lFore: 138, rArm: 32, rFore: 68,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeInOut')
      ]
    },

    // 13. Jump Catch (vertical leap snatch)
    jump_catch: {
      durationMs: 700,
      loop: false,
      tool: 'glove',
      keys: [
        kf(0.00, 'crouch', {
          px: 0, py: -34, torso: 22, head: -6, twist: 0.45, hipTwist: 0.4,
          lThigh: 48, lKnee: 64, rThigh: 20, rKnee: 60,
          lArm: 32, lFore: 88, rArm: -28, rFore: 34,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }),
        kf(0.22, 'takeoff', {
          px: 2, py: -56, torso: 6, head: -14, twist: 0.4, hipTwist: 0.35,
          lThigh: 24, lKnee: 28, rThigh: -10, rKnee: 26,
          lArm: 146, lFore: 160, rArm: 62, rFore: 108,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(0.50, 'apex', {
          px: 4, py: -68, torso: -4, head: -14, twist: 0.45, hipTwist: 0.35,
          lThigh: 72, lKnee: 112, rThigh: 28, rKnee: 106,
          lArm: 168, lFore: 174, rArm: 34, rFore: 82,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(0.80, 'land', {
          px: 5, py: -36, torso: 18, head: 2, twist: 0.5, hipTwist: 0.45,
          lThigh: 44, lKnee: 56, rThigh: -14, rKnee: 48,
          lArm: 78, lFore: 124, rArm: 30, rFore: 94,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(1.00, 'finish', {
          px: 5, py: -44, torso: 6, head: 2, twist: 0.5, hipTwist: 0.45,
          lThigh: 16, lKnee: 18, rThigh: -14, rKnee: 18,
          lArm: 48, lFore: 122, rArm: 22, rFore: 94,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 14. Fielder Throw (crow-hop & fire, release at 300ms = 0.60)
    throw: {
      durationMs: 500,
      loop: false,
      releaseAt: 0.60,
      tool: 'pitch',
      keys: [
        kf(0.00, 'transfer', {
          px: -6, py: -42, torso: 12, head: 6, twist: 0.4, hipTwist: 0.4,
          lThigh: 20, lKnee: 24, rThigh: -16, rKnee: 24,
          lArm: 34, lFore: 108, rArm: 26, rFore: 104,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.32, 'cock', {
          px: 2, py: -40, torso: 10, head: 6, twist: -0.1, hipTwist: 0.35,
          lThigh: 44, lKnee: 36, rThigh: -32, rKnee: 28,
          lArm: 88, lFore: 106, rArm: -116, rFore: -164,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.60, 'release', {
          px: 10, py: -40, torso: 24, head: 8, twist: 0.7, hipTwist: 0.7,
          lThigh: 32, lKnee: 24, rThigh: -44, rKnee: 42,
          lArm: 12, lFore: 100, rArm: -226, rFore: -218,
          ballVisible: 1, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(1.00, 'follow', {
          px: 15, py: -42, torso: 32, head: 8, twist: 0.85, hipTwist: 0.6,
          lThigh: 20, lKnee: 22, rThigh: -42, rKnee: 48,
          lArm: -28, lFore: 50, rArm: -324, rFore: -304,
          ballVisible: 0, lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 15. Headfirst Slide
    slide_head: {
      durationMs: 650,
      loop: false,
      tool: 'none',
      keys: [
        kf(0.00, 'approach', {
          px: -12, py: -40, torso: 26, head: 10, twist: 0.3, hipTwist: 0.3,
          lThigh: 48, lKnee: 44, rThigh: -34, rKnee: 56,
          lArm: -32, lFore: 46, rArm: 48, rFore: 118,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.26, 'launch', {
          px: -2, py: -27, torso: 68, head: 24, twist: 0.25, hipTwist: 0.25,
          lThigh: -38, lKnee: 28, rThigh: -64, rKnee: 18,
          lArm: 96, lFore: 94, rArm: 90, rFore: 92,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.60, 'slide', {
          px: 12, py: -10, torso: 86, head: 26, twist: 0.25, hipTwist: 0.25,
          lThigh: -78, lKnee: 12, rThigh: -86, rKnee: 10,
          lArm: 94, lFore: 92, rArm: 92, rFore: 90,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(1.00, 'reach', {
          px: 20, py: -10, torso: 84, head: 18, twist: 0.25, hipTwist: 0.25,
          lThigh: -80, lKnee: 16, rThigh: -86, rKnee: 12,
          lArm: 96, lFore: 94, rArm: 94, rFore: 92,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 16. Feet-First Slide (figure-4 baseball slide: hip on dirt, front leg extended, back leg tucked, torso back 30-40 deg, one hand raised)
    slide_feet: {
      durationMs: 650,
      loop: false,
      tool: 'none',
      keys: [
        kf(0.00, 'approach', {
          px: -12, py: -40, torso: 20, head: 8, twist: 0.35, hipTwist: 0.35,
          lThigh: 48, lKnee: 42, rThigh: -32, rKnee: 56,
          lArm: -28, lFore: 50, rArm: 44, rFore: 114,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.28, 'drop', {
          px: -6, py: -24, torso: -20, head: 6, twist: 0.42, hipTwist: 0.42,
          lThigh: 84, lKnee: 10, rThigh: 76, rKnee: 122,
          lArm: 52, lFore: 98, rArm: 124, rFore: 152,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.62, 'slide', {
          px: 0, py: -10, torso: -36, head: 8, twist: 0.48, hipTwist: 0.48,
          lThigh: 93, lKnee: 4, rThigh: 86, rKnee: 162,
          lArm: 46, lFore: 94, rArm: 146, rFore: 164,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(1.00, 'popup', {
          px: 6, py: -10, torso: -32, head: 10, twist: 0.48, hipTwist: 0.48,
          lThigh: 92, lKnee: 6, rThigh: 84, rKnee: 158,
          lArm: 52, lFore: 98, rArm: 138, rFore: 156,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 17. Tag Play (low sweeping glove tag)
    tag: {
      durationMs: 500,
      loop: false,
      tool: 'glove',
      keys: [
        kf(0.00, 'ready', {
          px: 0, py: -40, torso: 18, head: 8, twist: 0.5, hipTwist: 0.45,
          lThigh: 32, lKnee: 40, rThigh: -22, rKnee: 34,
          lArm: 42, lFore: 88, rArm: -16, rFore: 60,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }),
        kf(0.32, 'drop', {
          px: 5, py: -30, torso: 42, head: 18, twist: 0.55, hipTwist: 0.5,
          lThigh: 50, lKnee: 64, rThigh: -32, rKnee: 48,
          lArm: 56, lFore: 46, rArm: -40, rFore: 20,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(0.58, 'swipe', {
          px: 10, py: -27, torso: 48, head: 22, twist: 0.6, hipTwist: 0.5,
          lThigh: 52, lKnee: 66, rThigh: -36, rKnee: 52,
          lArm: 44, lFore: 30, rArm: -52, rFore: 10,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(1.00, 'show', {
          px: 6, py: -42, torso: 10, head: 2, twist: 0.5, hipTwist: 0.45,
          lThigh: 20, lKnee: 24, rThigh: -18, rKnee: 22,
          lArm: 122, lFore: 146, rArm: -14, rFore: 46,
          lArmFront: 1, rArmFront: 0, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 18. Fist Pump (strikeout celebration)
    fist_pump: {
      durationMs: 750,
      loop: false,
      tool: 'glove',
      keys: [
        kf(0.00, 'set', {
          px: 0, py: -45, torso: 4, head: 2, twist: 0.5, hipTwist: 0.45,
          lThigh: 16, lKnee: 18, rThigh: -14, rKnee: 16,
          lArm: 16, lFore: 88, rArm: 18, rFore: 78,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.30, 'cockUp', {
          px: 0, py: -46, torso: -8, head: -12, twist: 0.68, hipTwist: 0.55,
          lThigh: 18, lKnee: 16, rThigh: -16, rKnee: 16,
          lArm: -26, lFore: 60, rArm: 132, rFore: 158,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(0.60, 'pump', {
          px: 2, py: -40, torso: 14, head: -4, twist: 0.72, hipTwist: 0.6,
          lThigh: 30, lKnee: 36, rThigh: -22, rKnee: 32,
          lArm: -38, lFore: 44, rArm: 14, rFore: 138,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(1.00, 'proud', {
          px: 1, py: -44, torso: -2, head: -4, twist: 0.6, hipTwist: 0.5,
          lThigh: 18, lKnee: 20, rThigh: -16, rKnee: 18,
          lArm: -16, lFore: 68, rArm: 56, rFore: 144,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 19. High Five (home run dugout line celebration)
    high_five: {
      durationMs: 700,
      loop: false,
      tool: 'none',
      keys: [
        kf(0.00, 'approach', {
          px: -6, py: -44, torso: 8, head: 2, twist: 0.45, hipTwist: 0.4,
          lThigh: 24, lKnee: 28, rThigh: -18, rKnee: 26,
          lArm: -12, lFore: 44, rArm: 42, rFore: 102,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.32, 'raise', {
          px: 0, py: -50, torso: -4, head: -6, twist: 0.55, hipTwist: 0.5,
          lThigh: 30, lKnee: 36, rThigh: -16, rKnee: 32,
          lArm: -24, lFore: 46, rArm: 142, rFore: 158,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(0.56, 'slap', {
          px: 4, py: -51, torso: 4, head: -4, twist: 0.65, hipTwist: 0.5,
          lThigh: 26, lKnee: 34, rThigh: -20, rKnee: 38,
          lArm: -30, lFore: 38, rArm: 108, rFore: 118,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'swingAccel'),
        kf(1.00, 'land', {
          px: 8, py: -44, torso: 6, head: 0, twist: 0.5, hipTwist: 0.45,
          lThigh: 20, lKnee: 24, rThigh: -16, rKnee: 22,
          lArm: -8, lFore: 40, rArm: 36, rFore: 78,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    },

    // 20. Walk-off Jump (home-plate victory leap)
    walkoff_jump: {
      durationMs: 900,
      loop: false,
      tool: 'none',
      keys: [
        kf(0.00, 'crouch', {
          px: 0, py: -34, torso: 22, head: -2, twist: 0.6, hipTwist: 0.55,
          lThigh: 44, lKnee: 62, rThigh: 20, rKnee: 58,
          lArm: -36, lFore: 18, rArm: -42, rFore: 14,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }),
        kf(0.22, 'launch', {
          px: 0, py: -52, torso: -2, head: -12, twist: 0.75, hipTwist: 0.6,
          lThigh: 12, lKnee: 18, rThigh: -10, rKnee: 16,
          lArm: 134, lFore: 150, rArm: -134, rFore: -150,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(0.52, 'apex', {
          px: 0, py: -60, torso: -6, head: -14, twist: 0.9, hipTwist: 0.7,
          lThigh: 44, lKnee: 78, rThigh: -26, rKnee: 76,
          lArm: 148, lFore: 158, rArm: -148, rFore: -158,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut'),
        kf(0.80, 'land', {
          px: 0, py: -37, torso: 14, head: -6, twist: 0.75, hipTwist: 0.6,
          lThigh: 38, lKnee: 52, rThigh: -22, rKnee: 48,
          lArm: 138, lFore: 152, rArm: -138, rFore: -152,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeIn'),
        kf(1.00, 'cheer', {
          px: 0, py: -45, torso: -4, head: -10, twist: 0.85, hipTwist: 0.65,
          lThigh: 18, lKnee: 20, rThigh: -18, rKnee: 20,
          lArm: 148, lFore: 162, rArm: -148, rFore: -162,
          lArmFront: 0, rArmFront: 1, lLegFront: 1, rLegFront: 0
        }, 'easeOut')
      ]
    }
  };

  const CLIP_NAMES = Object.keys(CLIPS);

  // ---------------------------------------------------------------------------
  // 2-Bone Analytical IK (keeps lead hand locked on bat handle during swings)
  // ---------------------------------------------------------------------------
  function solveTwoBoneIK(sx, sy, tx, ty, l1, l2, bendDir) {
    let dx = tx - sx;
    let dy = ty - sy;
    let d = Math.hypot(dx, dy);
    const minD = Math.abs(l1 - l2) + 0.5;
    const maxD = l1 + l2 - 0.1;
    if (d < 1e-4) {
      dx = 0;
      dy = minD;
      d = minD;
    } else if (d < minD || d > maxD) {
      const clamped = clamp(d, minD, maxD);
      const ratio = clamped / d;
      dx *= ratio;
      dy *= ratio;
      d = clamped;
    }
    const cosA = clamp((l1 * l1 + d * d - l2 * l2) / (2 * l1 * d), -1, 1);
    const base = Math.atan2(dy, dx);
    const angle = base + bendDir * Math.acos(cosA);
    return {
      ex: sx + Math.cos(angle) * l1,
      ey: sy + Math.sin(angle) * l1,
      hx: sx + dx,
      hy: sy + dy
    };
  }

  // ---------------------------------------------------------------------------
  // Helper: normalize time t (0..1 or ms) and sample keyframes
  // ---------------------------------------------------------------------------
  function speedMultiplier(speed) {
    if (typeof speed !== 'number' || !Number.isFinite(speed) || speed <= 0) return 1;
    // Allow either multiplier (0.3..3) or player speed stat (30..100)
    return speed > 5 ? 0.6 + (clamp(speed, 20, 100) / 100) * 0.85 : speed;
  }

  function normalizeProgress(clip, t, opts) {
    let raw = typeof t === 'number' && Number.isFinite(t) ? t : 0;
    const isMs = (opts && (opts.unit === 'ms' || opts.ms === true)) || raw > 1;
    let u;
    if (clip.loop) {
      const sp = speedMultiplier(opts && opts.speed);
      if (isMs) {
        const cycle = clip.durationMs / sp;
        u = ((raw / cycle) % 1 + 1) % 1;
      } else {
        if (raw === 1 && sp === 1) {
          u = 1;
        } else {
          u = (((raw * sp) % 1) + 1) % 1;
        }
      }
    } else {
      u = isMs ? clamp(raw / clip.durationMs, 0, 1) : clamp(raw, 0, 1);
    }
    return u;
  }

  function sampleClipState(clip, u, lowSpec) {
    const keys = clip.keys;
    // Low-spec mode: quantize time to fewer steps while preserving exact release & endpoints
    let sampleU = u;
    if (lowSpec) {
      const exactRelease = typeof clip.releaseAt === 'number' && Math.abs(u - clip.releaseAt) < 1e-6;
      if (!exactRelease && u > 0 && u < 1) {
        const steps = 6;
        sampleU = Math.round(u * steps) / steps;
      }
    }

    let i = 0;
    while (i < keys.length - 2 && sampleU > keys[i + 1].at) i++;
    const k0 = keys[i];
    const k1 = keys[Math.min(i + 1, keys.length - 1)];
    const span = k1.at - k0.at;
    let local = span > 1e-9 ? clamp((sampleU - k0.at) / span, 0, 1) : 0;

    // Exact keyframe match check
    if (Math.abs(sampleU - k0.at) < 1e-6) local = 0;
    else if (Math.abs(sampleU - k1.at) < 1e-6) local = 1;

    const e = lowSpec ? local : applyEase(k1.ease, local);
    const state = {};
    for (let j = 0; j < NUMERIC_KEYS.length; j++) {
      const k = NUMERIC_KEYS[j];
      const v0 = k0.vals[k] !== undefined ? k0.vals[k] : DEFAULT_STATE[k];
      const v1 = k1.vals[k] !== undefined ? k1.vals[k] : DEFAULT_STATE[k];
      state[k] = lerp(v0, v1, e);
    }

    // Active keyframe label (nearest or exact)
    const activeKey = local === 0 ? k0.name : (local === 1 ? k1.name : (local < 0.5 ? k0.name : k1.name));
    return { state, keyframe: activeKey, sampleU };
  }

  // ---------------------------------------------------------------------------
  // Forward kinematics: compute all 12 joints + anchors from state
  // ---------------------------------------------------------------------------
  function buildPoseFromState(clipName, clip, state, keyframe, u, opts) {
    const buildName = (opts && BUILDS[opts.build]) ? opts.build : 'normal';
    const b = getBuild(buildName);
    const facing = (opts && (opts.facing === -1 || opts.left === true)) ? -1 : 1;
    const lowSpec = Boolean(opts && opts.lowSpec);
    const toolType = (opts && opts.tool) ? opts.tool : clip.tool;

    const torsoLen = BASE_DIMS.torsoLen * b.h;
    const neckToHead = BASE_DIMS.neckToHead * b.h;
    const shoulderDrop = BASE_DIMS.shoulderDrop * b.h;
    const shoulderHalfW = BASE_DIMS.shoulderHalfW * b.w;
    const hipHalfW = BASE_DIMS.hipHalfW * b.w;
    const upperArm = BASE_DIMS.upperArm * b.h;
    const forearm = BASE_DIMS.forearm * b.h;
    const thigh = BASE_DIMS.thigh * b.h;
    const shin = BASE_DIMS.shin * b.h;
    const batLen = BASE_DIMS.batLen;

    const torsoRad = state.torso * DEG;
    const headRad = state.head * DEG;

    const pelvis = { x: state.px, y: state.py * b.h };
    const torsoDirX = Math.sin(torsoRad);
    const torsoDirY = -Math.cos(torsoRad);
    const torsoPerpX = Math.cos(torsoRad);
    const torsoPerpY = Math.sin(torsoRad);

    const neck = {
      x: pelvis.x + torsoDirX * torsoLen,
      y: pelvis.y + torsoDirY * torsoLen
    };
    const head = {
      x: neck.x + Math.sin(headRad) * neckToHead,
      y: neck.y - Math.cos(headRad) * neckToHead
    };

    // Shoulder & hip anchors modulated by twist
    const sCenterX = pelvis.x + torsoDirX * (torsoLen - shoulderDrop);
    const sCenterY = pelvis.y + torsoDirY * (torsoLen - shoulderDrop);
    const sSpan = shoulderHalfW * (0.38 + 0.62 * Math.abs(state.twist));
    const sSign = state.twist >= 0 ? 1 : -1;

    const lShoulder = {
      x: sCenterX + torsoPerpX * sSpan * sSign,
      y: sCenterY + torsoPerpY * sSpan * sSign
    };
    const rShoulder = {
      x: sCenterX - torsoPerpX * sSpan * sSign,
      y: sCenterY - torsoPerpY * sSpan * sSign
    };

    const hSpan = hipHalfW * (0.4 + 0.6 * Math.abs(state.hipTwist));
    const hSign = state.hipTwist >= 0 ? 1 : -1;
    const lHip = {
      x: pelvis.x + torsoPerpX * hSpan * hSign,
      y: pelvis.y + torsoPerpY * hSpan * hSign + 1.5
    };
    const rHip = {
      x: pelvis.x - torsoPerpX * hSpan * hSign,
      y: pelvis.y - torsoPerpY * hSpan * hSign + 1.5
    };

    // Legs (shin = thigh - kneeBend; kneeBend clamped >= 0)
    const lThighRad = state.lThigh * DEG;
    const lShinRad = (state.lThigh - Math.max(0, state.lKnee)) * DEG;
    const lKnee = {
      x: lHip.x + Math.sin(lThighRad) * thigh,
      y: lHip.y + Math.cos(lThighRad) * thigh
    };
    const lFoot = {
      x: lKnee.x + Math.sin(lShinRad) * shin,
      y: lKnee.y + Math.cos(lShinRad) * shin
    };

    const rThighRad = state.rThigh * DEG;
    const rShinRad = (state.rThigh - Math.max(0, state.rKnee)) * DEG;
    const rKnee = {
      x: rHip.x + Math.sin(rThighRad) * thigh,
      y: rHip.y + Math.cos(rThighRad) * thigh
    };
    const rFoot = {
      x: rKnee.x + Math.sin(rShinRad) * shin,
      y: rKnee.y + Math.cos(rShinRad) * shin
    };

    // Right arm (throwing / power arm)
    const rArmRad = state.rArm * DEG;
    const rForeRad = state.rFore * DEG;
    const rElbow = {
      x: rShoulder.x + Math.sin(rArmRad) * upperArm,
      y: rShoulder.y + Math.cos(rArmRad) * upperArm
    };
    const rHand = {
      x: rElbow.x + Math.sin(rForeRad) * forearm,
      y: rElbow.y + Math.cos(rForeRad) * forearm
    };

    // Compute bat direction vector (either 3D horizontal swing plane or 2D batAngle)
    let batVecX;
    let batVecY;
    let batEffectiveAngle;
    if (state.batPlane > 0.5) {
      const yawRad = state.batYaw * DEG;
      const pitchRad = state.batPitch * DEG;
      // 3D horizontal plane projection onto 2D side/3/4 screen:
      // x = sin(yaw) * cos(pitch), y = -sin(pitch) (never dips down to ground!)
      // Subtle foreshortening depth bias so mid-zone barrel stays visible
      const rawX = Math.sin(yawRad) * Math.cos(pitchRad);
      const rawY = -Math.sin(pitchRad) + Math.cos(yawRad) * 0.10;
      const projLen = Math.hypot(rawX, rawY);
      const minProj = 0.42;
      const scaleProj = projLen < minProj ? (minProj / Math.max(projLen, 1e-4)) : 1;
      batVecX = rawX * scaleProj;
      batVecY = rawY * scaleProj;
      batEffectiveAngle = Math.atan2(batVecX, batVecY) / DEG;
    } else {
      const batRad = state.batAngle * DEG;
      const effScale = clamp(state.batScale, 0.35, 1.15);
      batVecX = Math.sin(batRad) * effScale;
      batVecY = Math.cos(batRad) * effScale;
      batEffectiveAngle = state.batAngle;
    }
    const batNormLen = Math.hypot(batVecX, batVecY) || 1;
    const batDirX = batVecX / batNormLen;
    const batDirY = batVecY / batNormLen;

    // Left arm (glove / lead arm)
    let lElbow;
    let lHand;

    if (toolType === 'bat' && state.twoHandBat > 0.5) {
      // Lock lead hand cleanly onto the bat handle just below right hand
      const gripTargetX = rHand.x - batDirX * 3.2;
      const gripTargetY = rHand.y - batDirY * 3.2;
      const ik = solveTwoBoneIK(lShoulder.x, lShoulder.y, gripTargetX, gripTargetY, upperArm, forearm, 1);
      lElbow = { x: ik.ex, y: ik.ey };
      lHand = { x: ik.hx, y: ik.hy };
    } else {
      const lArmRad = state.lArm * DEG;
      const lForeRad = state.lFore * DEG;
      lElbow = {
        x: lShoulder.x + Math.sin(lArmRad) * upperArm,
        y: lShoulder.y + Math.cos(lArmRad) * upperArm
      };
      lHand = {
        x: lElbow.x + Math.sin(lForeRad) * forearm,
        y: lElbow.y + Math.cos(lForeRad) * forearm
      };
    }

    // Tool joint (bat / glove / ball)
    let tool;
    if (toolType === 'bat') {
      const detached = state.batDetached > 0.2;
      const gripX = (state.twoHandBat > 0.5 ? (rHand.x + lHand.x) * 0.5 : rHand.x) + (detached ? state.batDetachX : 0);
      const gripY = (state.twoHandBat > 0.5 ? (rHand.y + lHand.y) * 0.5 : rHand.y) + (detached ? state.batDetachY : 0);
      let dx;
      let dy;
      let effAngle;
      if (detached) {
        effAngle = batEffectiveAngle + state.batDetachSpin;
        const effRad = effAngle * DEG;
        dx = Math.sin(effRad) * batLen;
        dy = Math.cos(effRad) * batLen;
      } else {
        effAngle = batEffectiveAngle;
        dx = batVecX * batLen;
        dy = batVecY * batLen;
      }
      const handleLen = Math.hypot(dx, dy) || 1;
      tool = {
        type: 'bat',
        x: gripX - (dx / handleLen) * 4,
        y: gripY - (dy / handleLen) * 4,
        tipX: gripX + dx,
        tipY: gripY + dy,
        angle: effAngle,
        scale: handleLen / batLen,
        detached,
        visible: true
      };
    } else if (toolType === 'pitch') {
      const hasBall = state.ballVisible > 0.5;
      tool = {
        type: hasBall ? 'ball' : 'glove',
        x: hasBall ? rHand.x : lHand.x,
        y: hasBall ? rHand.y : lHand.y,
        tipX: lHand.x,
        tipY: lHand.y,
        angle: hasBall ? state.rFore : state.lFore,
        detached: false,
        visible: true,
        glove: { x: lHand.x, y: lHand.y },
        ball: hasBall ? { x: rHand.x, y: rHand.y } : null
      };
    } else if (toolType === 'glove') {
      tool = {
        type: 'glove',
        x: lHand.x,
        y: lHand.y,
        tipX: lHand.x + Math.sin(state.lFore * DEG) * 5,
        tipY: lHand.y + Math.cos(state.lFore * DEG) * 5,
        angle: state.lFore,
        detached: false,
        visible: true,
        glove: { x: lHand.x, y: lHand.y },
        ball: null
      };
    } else if (toolType === 'ball') {
      tool = {
        type: 'ball',
        x: rHand.x,
        y: rHand.y,
        tipX: rHand.x,
        tipY: rHand.y,
        angle: state.rFore,
        detached: false,
        visible: true,
        glove: null,
        ball: { x: rHand.x, y: rHand.y }
      };
    } else {
      tool = {
        type: 'none',
        x: rHand.x,
        y: rHand.y,
        tipX: rHand.x,
        tipY: rHand.y,
        angle: 0,
        detached: false,
        visible: false
      };
    }

    // Ground-plane invariant: no body joint or anchor may sink below ground (y <= 0)
    const bodyPts = [
      head, neck, pelvis, lShoulder, rShoulder, lHip, rHip,
      lElbow, lHand, rElbow, rHand, lKnee, lFoot, rKnee, rFoot
    ];
    let maxBodyY = -Infinity;
    for (let i = 0; i < bodyPts.length; i++) {
      if (bodyPts[i].y > maxBodyY) maxBodyY = bodyPts[i].y;
    }
    const groundLift = maxBodyY > -2.4 ? (maxBodyY + 2.4) : 0;
    if (groundLift > 0) {
      for (let i = 0; i < bodyPts.length; i++) {
        bodyPts[i].y -= groundLift;
      }
      if (tool) {
        tool.y -= groundLift;
        tool.tipY -= groundLift;
        if (tool.glove) tool.glove.y -= groundLift;
        if (tool.ball) tool.ball.y -= groundLift;
      }
    }
    // Also ensure tool endpoints never sink below ground y = 0
    if (tool && (tool.y > 0 || tool.tipY > 0)) {
      const toolOver = Math.max(tool.y, tool.tipY);
      tool.y -= toolOver;
      tool.tipY -= toolOver;
    }

    // Apply facing flip cleanly to every x coordinate
    function flipPt(p) {
      return { x: p.x * facing, y: p.y };
    }

    const joints = {
      head: flipPt(head),
      neck: flipPt(neck),
      pelvis: flipPt(pelvis),
      lElbow: flipPt(lElbow),
      lHand: flipPt(lHand),
      rElbow: flipPt(rElbow),
      rHand: flipPt(rHand),
      lKnee: flipPt(lKnee),
      lFoot: flipPt(lFoot),
      rKnee: flipPt(rKnee),
      rFoot: flipPt(rFoot),
      tool: {
        ...tool,
        x: tool.x * facing,
        tipX: tool.tipX * facing,
        angle: tool.angle * facing,
        glove: tool.glove ? flipPt(tool.glove) : null,
        ball: tool.ball ? flipPt(tool.ball) : null
      }
    };

    const anchors = {
      lShoulder: flipPt(lShoulder),
      rShoulder: flipPt(rShoulder),
      lHip: flipPt(lHip),
      rHip: flipPt(rHip)
    };

    return {
      name: clipName,
      u,
      ms: u * clip.durationMs,
      keyframe,
      facing,
      build: buildName,
      lowSpec,
      toolType,
      joints,
      anchors,
      angles: {
        torso: state.torso * facing,
        head: state.head * facing,
        lThigh: state.lThigh * facing,
        lKnee: state.lKnee,
        rThigh: state.rThigh * facing,
        rKnee: state.rKnee,
        lArm: state.lArm * facing,
        lFore: state.lFore * facing,
        rArm: state.rArm * facing,
        rFore: state.rFore * facing,
        batAngle: state.batAngle * facing
      },
      order: {
        lArmFront: state.lArmFront >= 0.5,
        rArmFront: state.rArmFront >= 0.5,
        lLegFront: state.lLegFront >= 0.5,
        rLegFront: state.rLegFront >= 0.5
      },
      fx: {
        swingArc: lowSpec ? 0 : state.swingArc,
        ballVisible: state.ballVisible > 0.5,
        afterimage: !lowSpec && Boolean(opts && opts.afterimage)
      }
    };
  }

  // ---------------------------------------------------------------------------
  // Public pure function: Anim.pose(name, t, opts)
  // ---------------------------------------------------------------------------
  function pose(name, t, opts) {
    const clipName = CLIPS[name] ? name : 'bat_idle';
    const clip = CLIPS[clipName];
    const options = opts || {};
    const u = normalizeProgress(clip, t, options);
    const { state, keyframe } = sampleClipState(clip, u, Boolean(options.lowSpec));
    return buildPoseFromState(clipName, clip, state, keyframe, u, options);
  }

  function releaseMs(name) {
    const clip = CLIPS[name];
    if (!clip || typeof clip.releaseAt !== 'number') return null;
    return Math.round(clip.releaseAt * clip.durationMs);
  }

  function durationMs(name) {
    const clip = CLIPS[name];
    return clip ? clip.durationMs : 0;
  }

  function keyframes(name) {
    const clip = CLIPS[name];
    return clip ? clip.keys.map(k => ({ name: k.name, at: k.at, ms: Math.round(k.at * clip.durationMs) })) : [];
  }

  function list() {
    return CLIP_NAMES.slice();
  }

  // Deterministic player style helpers (for Codex integration in 7-D2)
  function hashId(id) {
    const s = String(id || 'p000');
    let h = 2166136261;
    for (let i = 0; i < s.length; i++) {
      h ^= s.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return (h >>> 0);
  }

  function deliveryFor(player) {
    if (player && player.delivery) {
      if (CLIPS[player.delivery]) return player.delivery;
      if (player.delivery === 'over' || player.delivery === 'overhand') return 'pitch_over';
      if (player.delivery === 'three' || player.delivery === 'threequarter') return 'pitch_three';
      if (['side', 'sidearm', 'under', 'underhand', 'submarine', 'pitch_under'].includes(player.delivery)) return 'pitch_side';
    }
    const forms = ['pitch_over', 'pitch_three', 'pitch_side'];
    const h = hashId(player && player.id);
    // Weighted natural distribution: ~50% overhand, ~35% 3/4, ~15% sidearm
    const r = h % 20;
    return r < 10 ? forms[0] : r < 17 ? forms[1] : forms[2];
  }

  function stanceFor(player) {
    if (player && (player.stance === 'bat_legkick' || player.stance === 'bat_toetap')) return player.stance;
    return (hashId(player && player.id) % 2 === 0) ? 'bat_legkick' : 'bat_toetap';
  }

  function buildFor(player) {
    if (player && BUILDS[player.build]) return player.build;
    const stats = player && player.stats;
    if (stats) {
      if ((stats.power || 0) >= 78 && (stats.speed || 70) < 70) return 'big';
      if ((stats.speed || 0) >= 82 && (stats.power || 70) < 66) return 'slim';
    }
    return 'normal';
  }

  // ---------------------------------------------------------------------------
  // Canvas Drawing Utilities
  // ---------------------------------------------------------------------------
  const OUTLINE = '#121e2b';

  function drawCapsule(ctx, a, b, width, fill, lowSpec) {
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = width + 2.4;
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.strokeStyle = fill;
    ctx.lineWidth = width;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
  }

  function drawLeg(ctx, hip, knee, foot, palette, limbScale, dirSign, isBack, lowSpec) {
    const pantsColor = isBack ? palette.pantsDark : palette.pants;
    const sockColor = isBack ? palette.sockDark : palette.sock;
    const shoeColor = isBack ? '#1c2430' : '#263242';
    const thighW = 8.4 * limbScale;
    const shinW = 6.8 * limbScale;

    // Thigh
    drawCapsule(ctx, hip, knee, thighW, pantsColor, lowSpec);
    // Upper shin (pants knee)
    const sockStart = {
      x: lerp(knee.x, foot.x, 0.58),
      y: lerp(knee.y, foot.y, 0.58)
    };
    drawCapsule(ctx, knee, sockStart, shinW, pantsColor, lowSpec);
    // Lower shin (team stirrup/sock)
    drawCapsule(ctx, sockStart, foot, shinW * 0.88, sockColor, lowSpec);

    // Cleat / Shoe oriented naturally (horizontal on ground, trailing on dives, toes-up on feet slide)
    const shinDx = foot.x - knee.x;
    const shinDy = foot.y - knee.y;
    const shinHorizontal = Math.abs(shinDx) > Math.abs(shinDy) * 1.35;
    let heelX;
    let heelY;
    let toeX;
    let toeY;
    if (shinHorizontal && shinDx * dirSign < 0) {
      // Trailing leg during dive / headfirst slide: toes point downward-back naturally
      heelX = foot.x;
      heelY = foot.y - 1.5;
      toeX = foot.x - dirSign * 2.5 * limbScale;
      toeY = foot.y + 5.8 * limbScale;
    } else if (shinHorizontal && shinDx * dirSign > 0) {
      // Extended front leg during feet-first slide: cleats-up!
      heelX = foot.x;
      heelY = foot.y + 2.2;
      toeX = foot.x + dirSign * 2.4 * limbScale;
      toeY = foot.y - 5.4 * limbScale;
    } else {
      heelX = foot.x - dirSign * 2.5 * limbScale;
      heelY = foot.y + 2.4;
      toeX = foot.x + dirSign * 6.8 * limbScale;
      toeY = foot.y + 2.4;
    }
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 6.2 * limbScale;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(heelX, heelY);
      ctx.lineTo(toeX, toeY);
      ctx.stroke();
    }
    ctx.strokeStyle = shoeColor;
    ctx.lineWidth = 4.2 * limbScale;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(heelX, heelY);
    ctx.lineTo(toeX, toeY);
    ctx.stroke();
    // White cleat accent
    if (!lowSpec && !shinHorizontal) {
      ctx.strokeStyle = '#e2e8f0';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(heelX + dirSign * 1.5, heelY + 1.4);
      ctx.lineTo(toeX - dirSign * 0.6, toeY + 1.4);
      ctx.stroke();
    }
  }

  function drawArm(ctx, shoulder, elbow, hand, palette, limbScale, isBack, lowSpec) {
    const sleeveColor = isBack ? palette.sleeveDark : palette.sleeve;
    const skinColor = isBack ? palette.skinDark : palette.skin;
    const upperW = 6.4 * limbScale;
    const foreW = 5.4 * limbScale;

    const sleeveEnd = {
      x: lerp(shoulder.x, elbow.x, 0.72),
      y: lerp(shoulder.y, elbow.y, 0.72)
    };
    // Jersey sleeve + undershirt
    drawCapsule(ctx, shoulder, sleeveEnd, upperW * 1.06, sleeveColor, lowSpec);
    // Lower upper-arm (skin)
    drawCapsule(ctx, sleeveEnd, elbow, upperW * 0.88, skinColor, lowSpec);
    // Forearm
    drawCapsule(ctx, elbow, hand, foreW, skinColor, lowSpec);
    // Hand circle
    ctx.fillStyle = skinColor;
    ctx.beginPath();
    ctx.arc(hand.x, hand.y, 3.1 * limbScale, 0, Math.PI * 2);
    ctx.fill();
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.2;
      ctx.stroke();
    }
  }

  function drawGlove(ctx, pos, limbScale, lowSpec) {
    const r = 5.8 * limbScale;
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.fillStyle = '#8b4c24';
    ctx.beginPath();
    ctx.arc(0, 0, r, 0, Math.PI * 2);
    ctx.fill();
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.fillStyle = '#c07a42';
      ctx.beginPath();
      ctx.arc(0.8, -0.5, r * 0.56, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#532910';
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(-r * 0.4, -r * 0.2);
      ctx.lineTo(r * 0.35, r * 0.35);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBall(ctx, pos, lowSpec) {
    ctx.save();
    ctx.translate(pos.x, pos.y);
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 3.3, 0, Math.PI * 2);
    ctx.fill();
    if (!lowSpec) {
      ctx.strokeStyle = '#1e293b';
      ctx.lineWidth = 1.0;
      ctx.stroke();
      ctx.strokeStyle = '#dc2626';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(-1.2, 0, 2.0, -0.8, 0.8);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawBat(ctx, tool, swingArc, lowSpec) {
    if (!tool || !tool.visible) return;
    const dx = tool.tipX - tool.x;
    const dy = tool.tipY - tool.y;
    const len = Math.hypot(dx, dy);
    if (len < 1) return;
    const ang = Math.atan2(dy, dx);

    // Subtle swing swoosh trail when swinging fast
    if (!lowSpec && swingArc > 0.25 && !tool.detached) {
      ctx.save();
      ctx.translate(tool.x, tool.y);
      ctx.strokeStyle = 'rgba(255, 248, 220, ' + (swingArc * 0.42).toFixed(2) + ')';
      ctx.lineWidth = 6 * swingArc;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.arc(0, 0, len * 0.82, ang - 0.75, ang, false);
      ctx.stroke();
      ctx.restore();
    }

    ctx.save();
    ctx.translate(tool.x, tool.y);
    ctx.rotate(ang);

    // Tapered baseball bat polygon (knob -> grip -> barrel)
    ctx.beginPath();
    ctx.moveTo(0, -1.5);
    ctx.lineTo(len * 0.35, -1.6);
    ctx.lineTo(len * 0.92, -3.5);
    ctx.quadraticCurveTo(len + 1.5, 0, len * 0.92, 3.5);
    ctx.lineTo(len * 0.35, 1.6);
    ctx.lineTo(0, 1.5);
    ctx.closePath();

    ctx.fillStyle = '#e5b878';
    ctx.fill();
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.3;
      ctx.stroke();
      // Grip tape
      ctx.fillStyle = '#242c38';
      ctx.fillRect(0.8, -1.6, len * 0.30, 3.2);
      // Knob
      ctx.fillStyle = '#1b232e';
      ctx.beginPath();
      ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
      ctx.fill();
      // Barrel wood sheen
      ctx.strokeStyle = 'rgba(255, 246, 224, 0.55)';
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      ctx.moveTo(len * 0.42, -1.3);
      ctx.lineTo(len * 0.88, -2.0);
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawTorso(ctx, pose, palette, buildObj, number, mirrorX, lowSpec) {
    const pelvis = pose.joints.pelvis;
    const neck = pose.joints.neck;
    const dx = neck.x - pelvis.x;
    const dy = neck.y - pelvis.y;
    const len = Math.hypot(dx, dy) || 26;
    const ang = Math.atan2(dy, dx); // from pelvis toward neck

    const topW = 10.6 * buildObj.w;
    const botW = 7.4 * buildObj.w;

    ctx.save();
    ctx.translate(pelvis.x, pelvis.y);
    ctx.rotate(ang);

    // Waist / pants top + belt
    ctx.fillStyle = palette.pants;
    ctx.beginPath();
    ctx.ellipse(2, 0, 5.2, botW * 1.02, 0, 0, Math.PI * 2);
    ctx.fill();

    // Jersey athletic trapezoid (pelvis at x=0 -> neck at x=len)
    ctx.beginPath();
    ctx.moveTo(2, -botW);
    ctx.lineTo(len - 2, -topW);
    ctx.quadraticCurveTo(len + 1.5, 0, len - 2, topW);
    ctx.lineTo(2, botW);
    ctx.closePath();

    ctx.fillStyle = palette.jersey;
    ctx.fill();
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.9;
      ctx.stroke();
      // Secondary jersey piping / placket stripe
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(4, 0);
      ctx.lineTo(len - 1, 0);
      ctx.stroke();
      // Collar V-trim
      ctx.strokeStyle = palette.accent;
      ctx.lineWidth = 1.8;
      ctx.beginPath();
      ctx.moveTo(len - 1.5, -3.5);
      ctx.lineTo(len - 5.2, 0);
      ctx.lineTo(len - 1.5, 3.5);
      ctx.stroke();
      // Belt
      ctx.fillStyle = palette.belt;
      ctx.fillRect(1.5, -botW * 0.96, 3.2, botW * 1.92);
    }

    // Jersey number on chest/back (un-mirrored so digits always read properly)
    if (number !== undefined && number !== null && number !== '') {
      ctx.save();
      ctx.translate(len * 0.50, 0);
      ctx.rotate(-ang);
      if (mirrorX < 0) ctx.scale(-1, 1);
      ctx.font = '800 ' + Math.round(9.5 * Math.min(1.12, buildObj.w)) + 'px system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      if (!lowSpec) {
        ctx.strokeStyle = palette.numOutline;
        ctx.lineWidth = 2.2;
        ctx.strokeText(String(number), 0, 0.5);
      }
      ctx.fillStyle = palette.numFill;
      ctx.fillText(String(number), 0, 0.5);
      ctx.restore();
    }

    ctx.restore();
  }

  function drawHeadAndCap(ctx, pose, palette, buildObj, dirSign, lowSpec) {
    const neck = pose.joints.neck;
    const head = pose.joints.head;
    const rx = BASE_DIMS.headRx * buildObj.head;
    const ry = BASE_DIMS.headRy * buildObj.head;
    const headAng = pose.angles.head * DEG;

    // Neck connector
    drawCapsule(ctx, neck, head, 4.8 * buildObj.limb, palette.skinDark, lowSpec);

    ctx.save();
    ctx.translate(head.x, head.y);
    ctx.rotate(headAng);

    // Head oval
    ctx.fillStyle = palette.skin;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.7;
      ctx.stroke();
      // Subtle eye dot on facing side for expressive charm
      ctx.fillStyle = '#1b2430';
      ctx.beginPath();
      ctx.arc(dirSign * rx * 0.42, 0.4, 1.25, 0, Math.PI * 2);
      ctx.fill();
    }

    // Baseball cap crown (upper hemisphere of head)
    ctx.fillStyle = palette.cap;
    ctx.beginPath();
    ctx.ellipse(0, -ry * 0.28, rx * 1.06, ry * 0.78, 0, Math.PI, Math.PI * 2);
    ctx.lineTo(rx * 1.06, -ry * 0.16);
    ctx.quadraticCurveTo(0, -ry * 0.04, -rx * 1.06, -ry * 0.16);
    ctx.closePath();
    ctx.fill();
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.6;
      ctx.stroke();
      // Cap front logo dot / secondary accent
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(dirSign * rx * 0.35, -ry * 0.55, 1.5, 0, Math.PI * 2);
      ctx.fill();
      // Cap top button
      ctx.fillStyle = palette.accent;
      ctx.beginPath();
      ctx.arc(0, -ry * 1.06, 1.3, 0, Math.PI * 2);
      ctx.fill();
    }

    // Cap brim (bill) projecting toward facing direction
    ctx.fillStyle = palette.brim;
    ctx.beginPath();
    ctx.moveTo(dirSign * rx * 0.15, -ry * 0.28);
    ctx.quadraticCurveTo(dirSign * rx * 1.15, -ry * 0.42, dirSign * (rx + 6.4), -ry * 0.14);
    ctx.lineTo(dirSign * (rx + 5.2), -ry * 0.02);
    ctx.quadraticCurveTo(dirSign * rx * 0.9, -ry * 0.12, dirSign * rx * 0.1, -ry * 0.12);
    ctx.closePath();
    ctx.fill();
    if (!lowSpec) {
      ctx.strokeStyle = OUTLINE;
      ctx.lineWidth = 1.3;
      ctx.stroke();
    }

    ctx.restore();
  }

  // Color helpers (simple hex darken so back limbs separate cleanly without allocations)
  function darkenHex(hex, factor) {
    if (typeof hex !== 'string' || hex[0] !== '#') return '#475569';
    let h = hex.slice(1);
    if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
    if (h.length < 6 || !/^[0-9a-fA-F]{6}/.test(h)) return hex;
    const r = clamp(Math.round(parseInt(h.slice(0, 2), 16) * factor), 0, 255);
    const g = clamp(Math.round(parseInt(h.slice(2, 4), 16) * factor), 0, 255);
    const b = clamp(Math.round(parseInt(h.slice(4, 6), 16) * factor), 0, 255);
    return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
  }

  function buildPalette(opts) {
    const colors = Array.isArray(opts.colors) && opts.colors.length >= 2
      ? opts.colors
      : (Array.isArray(opts.colors) && opts.colors.length === 1 ? [opts.colors[0], '#f8fafc'] : ['#1e3a8a', '#f8fafc']);
    const primary = colors[0] || '#1e3a8a';
    const secondary = colors[1] || '#f8fafc';
    const skin = opts.skin || '#e6b38a';
    const away = Boolean(opts.away);

    const jersey = away ? '#cfd6de' : primary;
    const pants = away ? '#c5cdd6' : '#f4f6f8';
    const sleeve = away ? primary : darkenHex(primary, 0.85);
    const accent = away ? primary : secondary;
    const cap = primary;
    const brim = darkenHex(primary, 0.78);
    const numFill = away ? primary : '#ffffff';
    const numOutline = away ? '#ffffff' : OUTLINE;

    return {
      jersey,
      pants,
      pantsDark: darkenHex(pants, 0.84),
      sleeve,
      sleeveDark: darkenHex(sleeve, 0.82),
      sock: primary,
      sockDark: darkenHex(primary, 0.78),
      belt: primary,
      accent,
      cap,
      brim,
      skin,
      skinDark: darkenHex(skin, 0.85),
      numFill,
      numOutline
    };
  }

  function drawBody(ctx, p, opts, palette, mirrorX) {
    const lowSpec = Boolean(opts.lowSpec || p.lowSpec);
    const buildName = (opts.build && BUILDS[opts.build]) ? opts.build : p.build;
    const buildObj = getBuild(buildName);
    const limbScale = buildObj.limb;
    const dirSign = p.facing;
    const j = p.joints;
    const a = p.anchors;
    const toolMode = opts.tool || p.toolType;

    // Ground shadow ellipse (stays anchored on ground y=1 and shrinks clearly when airborne)
    if (opts.shadow !== false) {
      const lowestY = Math.max(j.lFoot.y, j.rFoot.y, j.pelvis.y + 8);
      const airHeight = Math.max(0, -lowestY - 4);
      const isHorizontal = Math.abs(p.angles.torso) > 50;
      const airScale = clamp(1 - airHeight / 72, 0.34, 1);
      const rx = (isHorizontal ? 28 : 18) * buildObj.w * airScale;
      const ry = (isHorizontal ? 5.5 : 4.5) * airScale;
      const cx = (j.pelvis.x + j.lFoot.x + j.rFoot.x) / 3;
      const alpha = (lowSpec ? 0.28 : 0.38) * clamp(1 - airHeight / 95, 0.45, 1);
      ctx.fillStyle = 'rgba(10, 22, 34, ' + alpha.toFixed(2) + ')';
      ctx.beginPath();
      ctx.ellipse(cx, 1, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }

    const backLegIsLeft = !p.order.lLegFront;
    const backArmIsLeft = !p.order.lArmFront;

    // 1. Back leg
    if (backLegIsLeft) {
      drawLeg(ctx, a.lHip, j.lKnee, j.lFoot, palette, limbScale, dirSign, true, lowSpec);
    } else {
      drawLeg(ctx, a.rHip, j.rKnee, j.rFoot, palette, limbScale, dirSign, true, lowSpec);
    }

    // 2. Back arm (+ glove/ball if attached to back hand)
    if (backArmIsLeft) {
      drawArm(ctx, a.lShoulder, j.lElbow, j.lHand, palette, limbScale, true, lowSpec);
      if (toolMode === 'glove' || toolMode === 'pitch') drawGlove(ctx, j.lHand, limbScale, lowSpec);
    } else {
      drawArm(ctx, a.rShoulder, j.rElbow, j.rHand, palette, limbScale, true, lowSpec);
      if ((toolMode === 'pitch' && p.fx.ballVisible) || toolMode === 'ball') drawBall(ctx, j.rHand, lowSpec);
    }

    // 3. Front leg
    if (backLegIsLeft) {
      drawLeg(ctx, a.rHip, j.rKnee, j.rFoot, palette, limbScale, dirSign, false, lowSpec);
    } else {
      drawLeg(ctx, a.lHip, j.lKnee, j.lFoot, palette, limbScale, dirSign, false, lowSpec);
    }

    // 4. Torso + jersey + number
    drawTorso(ctx, p, palette, buildObj, opts.number, mirrorX, lowSpec);

    // 5. Head + baseball cap
    drawHeadAndCap(ctx, p, palette, buildObj, dirSign, lowSpec);

    // 6. Front arm (+ glove/ball if attached to front hand)
    if (backArmIsLeft) {
      drawArm(ctx, a.rShoulder, j.rElbow, j.rHand, palette, limbScale, false, lowSpec);
      if ((toolMode === 'pitch' && p.fx.ballVisible) || toolMode === 'ball') drawBall(ctx, j.rHand, lowSpec);
    } else {
      drawArm(ctx, a.lShoulder, j.lElbow, j.lHand, palette, limbScale, false, lowSpec);
      if (toolMode === 'glove' || toolMode === 'pitch') drawGlove(ctx, j.lHand, limbScale, lowSpec);
    }

    // 7. Bat (drawn in front of hands so grip reads cleanly)
    if (toolMode === 'bat') {
      drawBat(ctx, j.tool, p.fx.swingArc, lowSpec);
    }
  }

  // ---------------------------------------------------------------------------
  // Public draw function: Anim.draw(ctx, pose, opts)
  // ---------------------------------------------------------------------------
  function draw(ctx, p, opts) {
    if (!ctx || !p || !p.joints) return;
    const options = opts || {};
    const x = typeof options.x === 'number' ? options.x : 0;
    const y = typeof options.y === 'number' ? options.y : 0;
    const scale = typeof options.scale === 'number' ? options.scale : 1;
    const lowSpec = Boolean(options.lowSpec || p.lowSpec);
    const palette = buildPalette(options);

    // Avoid double-flip: only mirror canvas when explicit opts.facing differs from pose.facing
    const desiredFacing = options.facing === -1 ? -1 : (options.facing === 1 ? 1 : p.facing);
    const mirrorX = desiredFacing === p.facing ? 1 : -1;

    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale * mirrorX, scale);

    // Optional magic-pitch / high-speed afterimage trail (disabled in lowSpec)
    if (!lowSpec && options.afterimage && p.name && CLIPS[p.name]) {
      const count = typeof options.afterimage === 'number' ? clamp(Math.floor(options.afterimage), 1, 3) : 2;
      for (let k = count; k >= 1; k--) {
        const ghostU = clamp(p.u - k * 0.045, 0, 1);
        const ghostPose = pose(p.name, ghostU, {
          facing: p.facing,
          build: options.build || p.build,
          tool: options.tool || p.toolType,
          lowSpec: false
        });
        ctx.save();
        ctx.globalAlpha = 0.22 / k;
        drawBody(ctx, ghostPose, { ...options, shadow: false, afterimage: false }, palette, mirrorX);
        ctx.restore();
      }
    }

    drawBody(ctx, p, options, palette, mirrorX);
    ctx.restore();
  }

  return {
    pose,
    draw,
    releaseMs,
    durationMs,
    keyframes,
    list,
    deliveryFor,
    stanceFor,
    buildFor,
    EASINGS
  };
});
