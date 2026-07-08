# Frontend Member 3 — 3D Viewport Engineer (Three.js / R3F)
## Role: The Graphics Engineer
### BinaryMinds · Phase 2 Frontend Team

---

## Responsibility
You own the interactive 3D map canvas. You translate raw coordinate data into a GPU-accelerated tactical map using React Three Fiber (R3F) and `@react-three/drei`.

---

## Deliverables
| File | Purpose |
|------|---------|
| `frontend/src/components/StarMap.tsx` | GPU-accelerated 3D Star Grid canvas component |

---

## Technical Specifications

### 1. The Coplanar 3D System (Z = 0)
- Align all planetary meshes, visual rings, and laser vectors to a flat plane with `Z = 0` to preserve 2D Euclidean physics distance equations ($dz = 0.0$):
  $$D = \sqrt{(x_a - x_b)^2 + (y_a - y_b)^2 + 0^2}$$
- Map abstract nodes to True Kilometer Scale coordinates ($x_{p,\text{km}} = x_p \cdot 100,000$).
- Configure `<perspectiveCamera far={200000000} />` to avoid distant object clipping.
- Set up a scaled grid helper to span system boundaries. Use a minute fractional depth offset of `position={[0, 0, -0.1]}` to prevent visual Z-fighting (texture flickering) while keeping the grid helper perfectly aligned underneath the active planetary nodes:
  ```tsx
  <gridHelper args={[150000000, 30, '#1e293b', '#0f172a']} rotation={[Math.PI / 2, 0, 0]} position={[0, 0, -0.1]} />
  ```

### 2. Procedural Tower Rings
- Draw active towers along the physical radius boundary ($R$) of each planet mesh.
- Place towers at uniform angular intervals offset clockwise from the top vertical axis:
  $$\theta_t = \frac{\pi}{2} - \frac{2\pi \cdot t}{N}$$
  $$x_t = x_{p,\text{km}} + R \cdot \cos(\theta_t)$$
  $$y_t = y_{p,\text{km}} + R \cdot \sin(\theta_t)$$

### 3. Sleek Filament Connectors & Overlays
- Link lines must look like thin, glowing laser filaments. Force `lineWidth` values between `0.5` and `1.0` combined with opacity blending (`transparent={true}`, `opacity={0.6}`).
- Implement dynamic threat highlights:
  - Clean: Solid neon blue/green.
  - Saturated: Dashed flashing red.
  - Spoofed (Trust < 0.40): Warning amber with floating HTML billboard banners.
  - Jamming Target: R3F spinning wireframe crosshairs.

---

## Commit Checklist
- [ ] Star map meshes are locked flat on $Z=0$
- [ ] Nodes are scaled to True Kilometer Space ($100,000\times$)
- [ ] Towers are drawn procedurally at clockwise offsets from the top Y-axis
- [ ] Links render as thin filaments (`lineWidth <= 1.0` and `opacity={0.6}`)
- [ ] Viewport handles dynamic threat highlights (saturated, spoofed, targeted)
