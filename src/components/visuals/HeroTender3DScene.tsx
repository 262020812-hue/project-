import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

interface HeroTender3DSceneProps {
  className?: string;
}

function createFolioTexture(variant: 'etd' | 'compliance' | 'boq'): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 680;
  const ctx = canvas.getContext('2d');

  if (ctx) {
    // Matte architectural vellum base
    ctx.fillStyle = variant === 'compliance' ? '#F8F6F0' : '#FAF9F6';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle rule lines
    ctx.strokeStyle = 'rgba(11, 25, 44, 0.08)';
    ctx.lineWidth = 1;
    for (let y = 110; y < 630; y += 28) {
      ctx.beginPath();
      ctx.moveTo(42, y);
      ctx.lineTo(470, y);
      ctx.stroke();
    }

    // Navy header band
    ctx.fillStyle = '#0B192C';
    ctx.fillRect(0, 0, canvas.width, 82);

    // Accent strip
    ctx.fillStyle = variant === 'boq' ? '#15803D' : '#D95D16';
    ctx.fillRect(0, 82, canvas.width, 5);

    // Header typography
    ctx.fillStyle = '#FDBA74';
    ctx.font = '600 15px monospace';
    const tag =
      variant === 'etd'
        ? 'BPPA e-GP · TDS EXTRACTION'
        : variant === 'compliance'
          ? 'PPR-2025 · STATUTORY VAULT'
          : 'DECIMAL.JS · BOQ SCHEDULE';
    ctx.fillText(tag, 36, 36);

    ctx.fillStyle = '#FFFFFF';
    ctx.font = '700 22px sans-serif';
    const title =
      variant === 'etd'
        ? 'e-TD Eligibility & Securities'
        : variant === 'compliance'
          ? 'Document Readiness Matrix'
          : 'VAT & AIT Financial Engine';
    ctx.fillText(title, 36, 65);

    // Clause bars and verification indicators
    const rows =
      variant === 'etd'
        ? [
            { label: 'Turnover >= BDT 12.0 Cr', status: '#15803D', w: 320 },
            { label: 'Liquid Assets >= BDT 4.5 Cr', status: '#15803D', w: 290 },
            { label: 'BG Validity: 28d + 120d', status: '#D95D16', w: 260 },
            { label: 'Similar Bridge Exp. (5 yrs)', status: '#B45309', w: 340 },
            { label: 'PM Civil B.Sc. (10+ yrs)', status: '#15803D', w: 270 },
          ]
        : variant === 'compliance'
          ? [
              { label: 'DNCC Trade License 2025-26', status: '#15803D', w: 310 },
              { label: 'e-TIN & Income Tax Cert.', status: '#15803D', w: 285 },
              { label: 'VAT / BIN Registration', status: '#15803D', w: 250 },
              { label: 'Bank Credit Line Letter', status: '#B45309', w: 330 },
              { label: 'LGED Completion Cert. #89', status: '#15803D', w: 295 },
            ]
          : [
              { label: 'Item 01: Earthwork Excavation', status: '#0B192C', w: 315 },
              { label: 'Item 02: RCC M30 Pile Cap', status: '#0B192C', w: 335 },
              { label: 'Item 03: Bituminous Carpeting', status: '#0B192C', w: 290 },
              { label: 'Overhead + 7.5% VAT + 5% AIT', status: '#D95D16', w: 310 },
              { label: 'Baseline Bid: BDT 8.42 Cr', status: '#15803D', w: 275 },
            ];

    rows.forEach((row, idx) => {
      const y = 132 + idx * 92;
      ctx.fillStyle = '#FFFFFF';
      ctx.strokeStyle = 'rgba(11, 25, 44, 0.14)';
      ctx.lineWidth = 1.5;
      ctx.fillRect(36, y, 440, 68);
      ctx.strokeRect(36, y, 440, 68);

      ctx.fillStyle = row.status;
      ctx.beginPath();
      ctx.arc(58, y + 25, 6, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = '#0B192C';
      ctx.font = '600 17px sans-serif';
      ctx.fillText(row.label, 76, y + 30);

      ctx.fillStyle = 'rgba(11, 25, 44, 0.12)';
      ctx.fillRect(76, y + 44, row.w, 8);
      ctx.fillStyle = row.status;
      ctx.fillRect(76, y + 44, Math.round(row.w * 0.42), 8);
    });

    // Bottom folio mark
    ctx.fillStyle = 'rgba(11, 25, 44, 0.45)';
    ctx.font = '500 13px monospace';
    ctx.fillText('VERIFIED SOURCE CITATION · PAGE REF', 36, 646);
  }

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

function createPaperEdgeGeometry(width: number, height: number, depth: number): THREE.BoxGeometry {
  return new THREE.BoxGeometry(width, height, depth);
}

export const HeroTender3DScene: React.FC<HeroTender3DSceneProps> = ({ className = '' }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    let renderer: THREE.WebGLRenderer | null = null;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: true,
        alpha: true,
        powerPreference: 'high-performance',
      });
    } catch {
      setWebglFailed(true);
      return;
    }

    const gl = renderer.getContext();
    let isSoftwareGl = false;
    try {
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const rendererStr = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL)) : '';
      isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);
    } catch {
      isSoftwareGl = false;
    }

    const prefersReducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const pixelRatio = isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2);
    renderer.setPixelRatio(pixelRatio);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = false;

    const width = Math.max(container.clientWidth, 320);
    const height = Math.max(container.clientHeight, 320);
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Environment map via RoomEnvironment (zero external HDR assets)
    const pmrem = new THREE.PMREMGenerator(renderer);
    const envTarget = pmrem.fromScene(new RoomEnvironment(), 0.04);
    scene.environment = envTarget.texture;
    scene.environmentIntensity = 0.72;

    const camera = new THREE.PerspectiveCamera(34, width / height, 0.1, 40);
    camera.position.set(0.35, 0.28, 6.35);
    camera.lookAt(0, 0.02, 0);

    // Three-point architectural lighting rig
    const hemiLight = new THREE.HemisphereLight(0xfff8ee, 0x0b192c, 1.05);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff4e6, 1.75);
    keyLight.position.set(4.5, 5.5, 5.0);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0xfdba74, 0.85);
    rimLight.position.set(-4.0, 2.5, -3.0);
    scene.add(rimLight);

    const rootGroup = new THREE.Group();
    rootGroup.rotation.set(0.08, -0.26, 0.02);
    scene.add(rootGroup);

    const disposableGeometries: THREE.BufferGeometry[] = [];
    const disposableMaterials: THREE.Material[] = [];
    const disposableTextures: THREE.Texture[] = [];

    // 1. Brushed Aluminum Structural Spine (ambientCG brushed metal calibration)
    const spineGeo = new THREE.BoxGeometry(0.18, 3.35, 1.55);
    disposableGeometries.push(spineGeo);
    const spineMat = new THREE.MeshStandardMaterial({
      color: 0x9aa8ba,
      metalness: 1.0,
      roughness: 0.3,
    });
    disposableMaterials.push(spineMat);
    const spineMesh = new THREE.Mesh(spineGeo, spineMat);
    spineMesh.position.set(-1.35, 0, -0.18);
    rootGroup.add(spineMesh);

    // Base datum plate
    const plinthGeo = new THREE.BoxGeometry(3.55, 0.09, 1.85);
    disposableGeometries.push(plinthGeo);
    const plinthMat = new THREE.MeshStandardMaterial({
      color: 0x13263e,
      metalness: 0.35,
      roughness: 0.48,
    });
    disposableMaterials.push(plinthMat);
    const plinthMesh = new THREE.Mesh(plinthGeo, plinthMat);
    plinthMesh.position.set(0.08, -1.72, -0.15);
    rootGroup.add(plinthMesh);

    // 2. Three Layered Tender Folio Sheets with Procedural CanvasTexture (Matte paper PBR)
    const folioConfigs: Array<{
      variant: 'etd' | 'compliance' | 'boq';
      pos: [number, number, number];
      rotY: number;
    }> = [
      { variant: 'boq', pos: [0.44, 0.08, -0.58], rotY: -0.06 },
      { variant: 'compliance', pos: [0.16, 0.02, -0.12], rotY: -0.02 },
      { variant: 'etd', pos: [-0.14, -0.04, 0.36], rotY: 0.03 },
    ];

    const folioSideMat = new THREE.MeshStandardMaterial({
      color: 0xe9e4d8,
      metalness: 0.0,
      roughness: 0.88,
    });
    disposableMaterials.push(folioSideMat);

    folioConfigs.forEach((cfg) => {
      const tex = createFolioTexture(cfg.variant);
      disposableTextures.push(tex);
      const faceMat = new THREE.MeshStandardMaterial({
        map: tex,
        metalness: 0.0,
        roughness: 0.82,
      });
      disposableMaterials.push(faceMat);

      const sheetGeo = createPaperEdgeGeometry(2.05, 2.74, 0.038);
      disposableGeometries.push(sheetGeo);
      const sheetMesh = new THREE.Mesh(sheetGeo, [
        folioSideMat,
        folioSideMat,
        folioSideMat,
        folioSideMat,
        faceMat,
        folioSideMat,
      ]);
      sheetMesh.position.set(...cfg.pos);
      sheetMesh.rotation.y = cfg.rotY;
      rootGroup.add(sheetMesh);
    });

    // 3. Translucent Verified Indicator Slab (subtle glass look without expensive transmission passes on SwiftShader)
    const glassGeo = new THREE.BoxGeometry(0.94, 0.42, 0.06);
    disposableGeometries.push(glassGeo);
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x15803d,
      metalness: 0.1,
      roughness: 0.12,
      transparent: true,
      opacity: 0.86,
    });
    disposableMaterials.push(glassMat);
    const badgeMesh = new THREE.Mesh(glassGeo, glassMat);
    badgeMesh.position.set(0.76, 1.18, 0.66);
    badgeMesh.rotation.set(-0.04, -0.12, 0);
    rootGroup.add(badgeMesh);

    // 4. Precision Orange Spline Connector linking Tender Sheet -> Compliance Sheet -> BOQ Sheet
    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.78, 0.56, 0.42),
      new THREE.Vector3(-0.22, 0.42, 0.25),
      new THREE.Vector3(0.24, 0.22, -0.06),
      new THREE.Vector3(0.68, 0.14, -0.52),
    ]);
    const tubeGeo = new THREE.TubeGeometry(curve, 36, 0.024, 10, false);
    disposableGeometries.push(tubeGeo);
    const tubeMat = new THREE.MeshStandardMaterial({
      color: 0xd95d16,
      emissive: 0xd95d16,
      emissiveIntensity: 0.42,
      metalness: 0.2,
      roughness: 0.3,
    });
    disposableMaterials.push(tubeMat);
    const splineMesh = new THREE.Mesh(tubeGeo, tubeMat);
    rootGroup.add(splineMesh);

    // Anchor nodes along the spline
    const nodeGeo = new THREE.SphereGeometry(0.055, 16, 16);
    disposableGeometries.push(nodeGeo);
    const nodeMat = new THREE.MeshStandardMaterial({
      color: 0xfdba74,
      emissive: 0xd95d16,
      emissiveIntensity: 0.55,
      roughness: 0.22,
      metalness: 0.4,
    });
    disposableMaterials.push(nodeMat);

    [
      [-0.78, 0.56, 0.42],
      [0.24, 0.22, -0.06],
      [0.68, 0.14, -0.52],
    ].forEach(([x, y, z]) => {
      const node = new THREE.Mesh(nodeGeo, nodeMat);
      node.position.set(x, y, z);
      rootGroup.add(node);
    });

    // Pointer parallax targets & damped on-demand rendering
    let targetRotX = 0.08;
    let targetRotY = -0.26;
    let rafId: number | null = null;
    let isDisposed = false;
    const startTime = performance.now();

    const renderScene = () => {
      if (isDisposed || !renderer) return;
      renderer.render(scene, camera);
    };

    const stopLoop = () => {
      if (rafId !== null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
    };

    const tick = () => {
      if (isDisposed) return;
      const elapsed = (performance.now() - startTime) * 0.001;
      const idleOffset =
        !prefersReducedMotion && !isSoftwareGl ? Math.sin(elapsed * 0.65) * 0.035 : 0;

      rootGroup.rotation.x += (targetRotX - rootGroup.rotation.x) * 0.08;
      rootGroup.rotation.y += (targetRotY + idleOffset - rootGroup.rotation.y) * 0.08;

      if (!prefersReducedMotion && !isSoftwareGl) {
        badgeMesh.position.y = 1.18 + Math.sin(elapsed * 1.1) * 0.03;
      }

      renderScene();

      const settled =
        Math.abs(targetRotX - rootGroup.rotation.x) < 0.001 &&
        Math.abs(targetRotY + idleOffset - rootGroup.rotation.y) < 0.001;

      if ((!prefersReducedMotion && !isSoftwareGl) || !settled) {
        rafId = requestAnimationFrame(tick);
      } else {
        rafId = null;
      }
    };

    const kickRender = () => {
      if (isDisposed) return;
      if (prefersReducedMotion || isSoftwareGl) {
        rootGroup.rotation.x = targetRotX;
        rootGroup.rotation.y = targetRotY;
        renderScene();
        return;
      }
      if (rafId === null) {
        rafId = requestAnimationFrame(tick);
      }
    };

    // Initial crisp frame
    renderScene();
    if (!prefersReducedMotion && !isSoftwareGl) {
      rafId = requestAnimationFrame(tick);
    }

    const onPointerMove = (e: PointerEvent) => {
      if (prefersReducedMotion) return;
      const rect = container.getBoundingClientRect();
      const nx = (e.clientX - rect.left) / Math.max(rect.width, 1) - 0.5;
      const ny = (e.clientY - rect.top) / Math.max(rect.height, 1) - 0.5;
      targetRotY = -0.26 + nx * 0.24;
      targetRotX = 0.08 + ny * 0.14;
      kickRender();
    };

    const onPointerLeave = () => {
      targetRotX = 0.08;
      targetRotY = -0.26;
      kickRender();
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    const resizeObserver = new ResizeObserver((entries) => {
      if (isDisposed || !renderer) return;
      for (const entry of entries) {
        const w = Math.max(entry.contentRect.width, 280);
        const h = Math.max(entry.contentRect.height, 280);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);
        renderScene();
      }
    });
    resizeObserver.observe(container);

    const onContextLost = (e: Event) => {
      e.preventDefault();
      stopLoop();
    };
    const onContextRestored = () => {
      renderScene();
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', onContextRestored);

    return () => {
      isDisposed = true;
      stopLoop();
      resizeObserver.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      if (renderer) {
        renderer.domElement.removeEventListener('webglcontextlost', onContextLost);
        renderer.domElement.removeEventListener('webglcontextrestored', onContextRestored);
      }
      disposableGeometries.forEach((g) => g.dispose());
      disposableMaterials.forEach((m) => m.dispose());
      disposableTextures.forEach((t) => t.dispose());
      envTarget.dispose();
      pmrem.dispose();
      renderer?.dispose();
    };
  }, []);

  if (webglFailed) {
    return (
      <div
        className={`rounded-xl border border-white/15 bg-[#13263E] p-6 flex flex-col justify-between ${className}`}
        role="img"
        aria-label="Layered Bangladesh e-TD tender folios, PPR-2025 compliance matrix, and Decimal.js BOQ workspace model"
      >
        <p className="text-xs font-mono text-[#FDBA74]">INTERACTIVE TENDER FOLIO ARCHITECTURE</p>
        <div className="space-y-3 my-4">
          <div className="p-3 rounded-lg bg-[#0B192C] border border-white/10 text-xs text-white/90">
            01 · e-TD Eligibility & Securities Extraction (Filename + Page Citation)
          </div>
          <div className="p-3 rounded-lg bg-[#0B192C] border border-white/10 text-xs text-white/90">
            02 · PPR-2025 Statutory Compliance Vault Match
          </div>
          <div className="p-3 rounded-lg bg-[#0B192C] border border-white/10 text-xs text-white/90">
            03 · Decimal.js BOQ Costing & Scenario Margin Model
          </div>
        </div>
        <p className="text-[11px] text-white/65">Human-reviewed bid assembly workflow</p>
      </div>
    );
  }

  return (
    <div
      ref={mountRef}
      role="img"
      aria-label="3D architectural model of stacked e-TD tender folios linked to compliance matrix and Decimal.js BOQ schedule"
      className={`w-full h-full min-h-[340px] ${className}`}
    />
  );
};
