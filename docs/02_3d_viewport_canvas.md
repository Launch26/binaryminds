# 02_3d_viewport_canvas.md — Maximized 3D Star Grid Viewport Specification

## 1. Mathematical Foundations & Geometric Constants

To keep coordinate mechanics aligned across our R3F canvas and the physics backend model, we utilize several mathematical formulas:

### A. Z-Horizon Clamping (Z = 0)
To avoid orbital, panning, and zoom clipping glitches, we lock all planets, rings, and lasers flat to the $Z = 0$ plane:
$$D = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2 + (0 - 0)^2} = \sqrt{(x_2 - x_1)^2 + (y_2 - y_1)^2}$$

### B. True Kilometer Scale Conversion
Abstract coordinates $(x,y)$ from the backend are multiplied by a scale factor of $100,000$ to map them to true kilometer space:
$$x_{p,\text{km}} = x_p \cdot 100,000$$
$$y_{p,\text{km}} = y_p \cdot 100,000$$

### C. Procedural Angular Tower Rings
Active perimeter towers ($t \in [0, N-1]$) are positioned uniformly along the physical planet radius boundary ($R$) starting clockwise from the top vertical axis:
$$\theta_t = \frac{\pi}{2} - \frac{2\pi \cdot t}{N}$$
$$x_t = x_{p,\text{km}} + R \cdot \cos(\theta_t)$$
$$y_t = y_{p,\text{km}} + R \cdot \sin(\theta_t)$$

### D. Z-Fighting Prevention & Camera Bounds
- Vertical grid offset: `position={[0, 0, -0.1]}` to prevent GPU texture z-fighting/flickering.
- Perspective camera bounds: `<perspectiveCamera far={200000000} />` to avoid distant planet clipping.

---

## 2. Component File Structure

```
src/components/
├── StarMap.tsx        # Viewport Canvas wrapper, gridHelper, light sources, OrbitControls
├── PlanetMesh.tsx     # Orbital planet body, atmosphere overlay, perimeter rings
└── LinkFilament.tsx   # Neon laser connectors, threat level colors, and dash materials
```

---

## 3. R3F Shader/Material Configurations

### Link Filament Laser Materials
```tsx
import React from 'react';
import { Line } from '@react-three/drei';

interface LinkFilamentProps {
  points: [number, number, number][];
  status: 'ok' | 'saturated' | 'spoofed' | 'jammed';
  isActivePath: boolean;
}

export const LinkFilament: React.FC<LinkFilamentProps> = ({ points, status, isActivePath }) => {
  let color = 'rgba(255, 255, 255, 0.05)';
  let lineWidth = 0.4;
  let isDashed = true;

  if (isActivePath) {
    color = '#00f2fe';
    lineWidth = 1.0;
    isDashed = false;
  } else if (status === 'saturated') {
    color = '#ef4444';
    lineWidth = 0.6;
    isDashed = true;
  } else if (status === 'spoofed') {
    color = '#f59e0b';
    lineWidth = 0.8;
    isDashed = false;
  }

  return (
    <Line
      points={points}
      color={color}
      lineWidth={lineWidth}
      dashed={isDashed}
      dashScale={100000}
      gapSize={300000}
      dashSize={500000}
      transparent
      opacity={0.65}
    />
  );
};
```

---

## 4. Procedural Math Verification and Scale Calculations
For a planet with radius $R = 6,371$ km at coordinate position $(150, 100)$ with $N=4$ towers:
* Scaled center: $x_{p,\text{km}} = 15,000,000$ km, $y_{p,\text{km}} = 10,000,000$ km.
* Tower 0 ($t=0$): $\theta_0 = 90^\circ \implies (\cos 90^\circ, \sin 90^\circ) = (0, 1) \implies (15,000,000, 10,006,371)$.
* Tower 1 ($t=1$): $\theta_1 = 0^\circ \implies (\cos 0^\circ, \sin 0^\circ) = (1, 0) \implies (15,006,371, 10,000,000)$.
* Tower 2 ($t=2$): $\theta_2 = -90^\circ \implies (\cos -90^\circ, \sin -90^\circ) = (0, -1) \implies (15,000,000, 9,993,629)$.
* Tower 3 ($t=3$): $\theta_3 = -180^\circ \implies (\cos -180^\circ, \sin -180^\circ) = (-1, 0) \implies (14,993,629, 10,000,000)$.
This verifies the circular perimeter placement of all communication arrays on the planet surface.
